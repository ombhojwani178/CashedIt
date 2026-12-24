package com.cashedit.cashedit;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.CookieManager;
import java.util.UUID;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:cashed_test;MODE=MySQL",
        "spring.datasource.username=",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.flyway.enabled=false",
        "cashed.delay=9999999",
        "spring.jpa.defer-datasource-initialization=true",
        "spring.sql.init.data-locations=classpath:db/migration/V4__financial_accounts.sql,classpath:db/migration/V6__budget_periods.sql,classpath:db/migration/V7__recurring_rules.sql",
        "spring.jpa.show-sql=false"
})
class CashedItApplicationTests {
    @LocalServerPort
    int port;

    private HttpClient client;
    private String csrf;
    private final String password = UUID.randomUUID().toString();

    private void anonymous() {
        client = HttpClient.newBuilder().cookieHandler(new CookieManager()).build();
        csrf = null;
    }

    private void token() throws Exception {
        csrf = request("GET", "auth/csrf", "", 200).get("token").asString();
    }

    private String credentials(String email) {
        return json.writeValueAsString(java.util.Map.of(
                "email", email, "password", password, "fullName", "Test User"));
    }

    private void signUp(String email) throws Exception {
        anonymous();
        token();
        var account = request("POST", "auth/register", credentials(email), 201);
        assertFalse(account.has("passwordHash"));
        assertEquals(account, request("POST", "auth/login", credentials(email), 200));
        token();
        assertEquals(account, request("GET", "auth/me", "", 200));
    }

    @Test
    void authenticationAndCsrf() throws Exception {
        anonymous();
        request("GET", "auth/me", "", 401);
        request("GET", "expenses", "", 401);
        request("GET", "categories", "", 401);
        String email = "login@example.org";
        request("POST", "auth/register", credentials(email), 403);
        token();
        request("POST", "auth/register", credentials("invalid"), 400);
        request("POST", "auth/register", credentials(email).replace(password, "short"), 400);
        request("POST", "auth/register", credentials(email).replace(password, "é".repeat(37)), 400);
        request("POST", "auth/register", credentials(email), 201);
        request("POST", "auth/register", credentials("LOGIN@example.org"), 409);
        request("POST", "auth/login", credentials(email).replace(password, password + "x"), 401);
        request("POST", "auth/login", credentials(email), 200);
        request("POST", "categories", "{}", 403); // pre-login token is invalid
        csrf = null;
        request("POST", "auth/logout", "", 403);
        token();
        request("POST", "auth/logout", "", 204);
        request("GET", "auth/me", "", 401);
        request("GET", "expenses", "", 401);
    }

    @Test
    void accountsCannotShareRecordsOrDashboardTotals() throws Exception {
        signUp("alice@example.org");
        String name = json.writeValueAsString(java.util.Map.of("name", "Shared name"));
        long category = request("POST", "categories", name, 201).get("id").asLong();
        String body = """
                {"title":"Test","amount":20,"expenseDate":"2025-01-01","categoryId":%d,"userId":1}
                """;
        long id = request("POST", "expenses", body.formatted(category), 201).get("id").asLong();
        var alice = client;
        signUp("bob@example.org");
        assertEquals(14, request("GET", "categories", "", 200).size());
        assertEquals(0, request("GET", "expenses", "", 200).size());
        for (String method : new String[]{"GET","PUT","DELETE"}) {
            request(method, "categories/" + category, name, 404);
            request(method, "expenses/" + id, body.formatted(category), 404);
        }
        request("GET", "expenses?categoryId=" + category, "", 404);
        request("POST", "expenses", body.formatted(category), 404);
        long own = request("POST", "categories", name, 201).get("id").asLong();
        var bobExpense = request("POST", "expenses", body.formatted(own).replace(":20,", ":35,"), 201);
        request("PUT", "expenses/" + bobExpense.get("id").asLong(), body.formatted(category), 404);
        assertDashboard(35);
        client = alice;
        assertDashboard(20);
        request("GET", "categories/" + own, "", 404);
        request("GET", "expenses/" + bobExpense.get("id").asLong(), "", 404);
    }

    private void assertDashboard(int expected) throws Exception {
        var export = request("GET", "users/me/export", "", 200);
        assertEquals(1, export.get("expenses").size());
        assertEquals(expected, export.get("expenses").get(0).get("amount").asDouble());
        assertEquals(15, export.get("categories").size());
        assertFalse(export.toString().contains("password"));
        var counts = request("GET", "users/me/statistics", "", 200);
        assertEquals(1, counts.get("transactions").asInt());
        assertEquals(15, counts.get("categories").asInt());
        for (String url : new String[]{"expenses", "expenses?startDate=2025-01-01&endDate=2025-01-31"}) {
            var rows = request("GET", url, "", 200);
            assertEquals(1, rows.size());
            assertEquals(expected, rows.get(0).get("amount").asDouble());
        }
    }
    @Test
    void profileAndPreferencesPersist() throws Exception {
        anonymous();
        token();
        request("GET", "users/me/export", "", 401);
        request("GET", "users/me/statistics", "", 401);
        request("GET", "users/me/preferences", "", 401);
        request("PATCH", "users/me", "{}", 401);
        String email = "profile@example.org";
        signUp(email);
        String path = "users/me/preferences";
        assertEquals(1, request("GET", path, "", 200).get("monthStart").asInt());
        request("PATCH", "users/me", "{\"fullName\":\"  \"}", 400);
        var profile = request("PATCH", "users/me", """
                {"fullName":"  New Name ","email":"another@example.org","id":33}
                """, 200);
        assertEquals(email, profile.get("email").asString());
        assertTrue(profile.has("createdAt"));
        String prefs = """
                {"appearance":"system","dateFormat":"iso","monthStart":28,"weekStart":"sunday",
                 "dashboardRange":"week","currency":"INR"}
                """;
        request("PUT", path, prefs.replace("28", "29"), 400);
        request("PUT", path, prefs.replace("INR", "USD"), 400);
        request("PUT", path, prefs, 200);
        request("POST", "auth/logout", "", 204);
        token();
        var login = request("POST", "auth/login", credentials(email), 200);
        assertEquals("New Name", login.get("fullName").asString());
        assertEquals(json.readTree(prefs), request("GET", path, "", 200));
        signUp("another@example.org");
        assertEquals(1, request("GET", path, "", 200).get("monthStart").asInt());
    }

    @Test
    void passwordChangeRevokesBothSessionsOnlyForOwner() throws Exception {
        signUp("other@example.org");
        var other = client;
        String email = "change@example.org";
        signUp(email);
        var first = client;
        anonymous();
        token();
        request("POST", "auth/login", credentials(email), 200);
        token();
        String path = "users/me/password";
        String next = UUID.randomUUID().toString();
        String body = """
                {"currentPassword":"%s","newPassword":"%s","confirmPassword":"%s"}
                """;
        request("PUT", path, body.formatted(next, password, password), 400);
        request("PUT", path, body.formatted(password, password, password), 400);
        request("PUT", path, body.formatted(password, next, password), 400);
        request("PUT", path, body.formatted(password, "short", "short"), 400);
        request("PUT", path, body.formatted(password, next, next), 204);
        request("GET", "auth/me", "", 401);
        client = first;
        request("GET", "expenses", "", 401);
        token();
        request("POST", "auth/login", credentials(email), 401);
        request("POST", "auth/login", credentials(email).replace(password, next), 200);
        client = other;
        request("GET", "auth/me", "", 200);
    }

    private final JsonMapper json = new JsonMapper();

    private JsonNode request(String method, String path, String body, int expected) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/" + path))
                .timeout(java.time.Duration.ofSeconds(10))
                .header("Content-Type", "application/json")
                .method(method, HttpRequest.BodyPublishers.ofString(body));
        if (csrf != null) builder.header("X-CSRF-TOKEN", csrf);
        var request = builder.build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());
        assertEquals(expected, response.statusCode(), response.body());
        if (expected == 204) {
            assertTrue(response.body().isEmpty());
            return null;
        }
        var result = json.readTree(response.body());
        if (expected == 201 && (path.equals("expenses") || path.equals("categories"))) {
            assertEquals("/api/" + path + "/" + result.get("id").asLong(),
                    response.headers().firstValue("Location").orElseThrow());
        }
        return result;
    }

    @Test
    void categoryAndExpenseLifecycle() throws Exception {
        signUp(UUID.randomUUID() + "@example.org");
        String category = "{\"name\":\" Travel \"}";
        long id = request("POST", "categories", category, 201).get("id").asLong();
        String path = "categories/" + id;
        assertEquals("Travel", request("GET", path, "", 200).get("name").asString());
        request("POST", "categories", category, 409);
        String expense = """
                {"title":"Bus","amount":12.50,"expenseDate":"2024-02-29","categoryId":%d}
                """.formatted(id);
        long expenseId = request("POST", "expenses", expense, 201).get("id").asLong();
        String item = "expenses/" + expenseId;
        request("DELETE", path, "", 409);
        request("PUT", path, "{\"name\":\"Transport\"}", 200);
        request("PUT", item, expense.replace("12.50", "14.75"), 200);
        var saved = request("GET", item, "", 200);
        assertEquals("Transport", saved.get("categoryName").asString());
        assertEquals(14.75, saved.get("amount").asDouble());
        assertEquals(saved, request("GET", "expenses?categoryId=" + id, "", 200).get(0));
        assertEquals(saved, request("GET", "expenses?startDate=2024-02-29&endDate=2024-02-29", "", 200).get(0));
        request("DELETE", item, "", 204);
        request("GET", item, "", 404);
        request("DELETE", path, "", 204);
        request("GET", path, "", 404);
    }

    @Test
    void rejectsInvalidBodies() throws Exception {
        signUp(UUID.randomUUID() + "@example.org");
        request("POST", "categories", "{", 400);
        assertTrue(request("POST", "categories", "{\"name\":\" \"}", 400).get("fieldErrors").has("name"));
        var errors = request("POST", "expenses", """
                {"title":"","amount":0,"expenseDate":"2999-01-01","categoryId":0}
                """, 400).get("fieldErrors");
        for (String field : new String[]{"title", "amount", "expenseDate", "categoryId"}) {
            assertTrue(errors.has(field), field);
        }
    }

    @Test
    void rejectsInvalidFiltersAndIds() throws Exception {
        signUp(UUID.randomUUID() + "@example.org");
        request("GET", "expenses/0", "", 400);
        request("GET", "categories/abc", "", 400);
        request("GET", "expenses?startDate=2024-02-02", "", 400);
        request("GET", "expenses?startDate=2024-02-02&endDate=2024-02-01", "", 400);
        request("GET", "expenses?categoryId=1&startDate=2024-02-02", "", 400);
    }

    private long wallet(String name,String kind,int opening) throws Exception {
        return request("POST","accounts","""
            {"name":"%s","kind":"%s","opening":%d,"creditLimit":25000,"billingDay":1,"dueDay":20}
            """.formatted(name,kind,opening),201).get("id").asLong();
    }

    private long category(String kind) throws Exception {
        return request("POST","categories","""
            {"name":"My category","kind":"%s"}
            """.formatted(kind),201).get("id").asLong();
    }

    private String posting(String kind,Long category,long source,Long destination,String amount) {
        return """
            {"title":"Trial","kind":"%s","amount":%s,"date":"2025-01-15","categoryId":%s,
             "accountId":%d,"destinationId":%s,"paymentMethod":"OTHER"}
            """.formatted(kind,amount,category,source,destination);
    }

    private void money(JsonNode row,String field,String value) {
        assertEquals(0,new java.math.BigDecimal(value).compareTo(row.get(field).decimalValue()),field);
    }

    @Test
    void ledgerScenario() throws Exception {
        signUp("ledger@example.org");
        long bank=wallet("Bank","SAVINGS",10000), cash=wallet("Cash","CASH",2000);
        long income=category("INCOME"), expense=category("EXPENSE");
        request("POST","transactions",posting("INCOME",income,bank,null,"5000"),201);
        request("POST","transactions",posting("EXPENSE",expense,bank,null,"1500"),201);
        request("POST","transactions",posting("TRANSFER",null,bank,cash,"2000"),201);
        long card=wallet("Card","CREDIT_CARD",0);
        request("POST","transactions",posting("EXPENSE",expense,card,null,"1000"),201);
        request("POST","transactions",posting("TRANSFER",null,bank,card,"500"),201);
        var accounts=request("GET","accounts","",200);
        money(accounts.get(0),"balance","11000");
        money(accounts.get(1),"balance","4000");
        money(accounts.get(2),"outstanding","500");
        var totals=request("GET","summary","",200);
        money(totals,"income","5000");
        money(totals,"expenses","2500");
        money(totals,"cashFlow","2500");
        money(totals,"netWorth","14500");
        var archive = request("GET","users/me/export","",200);
        assertEquals(3, archive.get("accounts").size());
        assertEquals(5, archive.get("transactions").size());
        assertEquals(2, archive.get("expenses").size());
        money(totals,"savingsRate","50");
        for(String endpoint:new String[]{"analytics","reports"}) {
            var report=request("GET",endpoint+"?start=2025-01-01&end=2025-01-31","",200);
            assertEquals(totals,report.get("summary"));
            money(report.get("trend").get(0),"netWorth","14500");
            money(report.get("trend").get(0),"rate","50");
            money(report,"averageExpense","1250");
            money(report,"largestExpense","1500");
            assertEquals(endpoint.equals("reports")?5:0,report.get("transactions").size());
        }
        money(request("GET","analytics?accountId="+card,"",200).get("summary"),"expenses","1000");
        assertEquals(2,request("GET","categories/totals","",200).size());
        assertEquals(5,request("GET","transactions?size=2","",200).get("total").asInt());
        request("POST","transactions",posting("TRANSFER",null,bank,bank,"1"),400);
        request("DELETE","accounts/"+bank,"",400);
        var id=request("POST","transactions",posting("EXPENSE",expense,cash,null,"0.10"),201).get("id").asLong();
        request("PUT","transactions/"+id,posting("EXPENSE",expense,bank,null,"0.29"),200);
        money(request("GET","summary","",200),"netWorth","14499.71");
        request("DELETE","transactions/"+id,"",204);
        money(request("GET","summary","",200),"netWorth","14500");
        signUp("outsider@example.org");
        request("GET","transactions/"+id,"",404);
        assertEquals(0,request("GET","reports","",200).get("transactions").size());
        request("POST","transactions",posting("TRANSFER",null,wallet("Cash","CASH",10),bank,"1"),404);
        money(request("GET","summary","",200),"expenses","0");
    }

    @Test
    void budgetBoundariesAndHistory() throws Exception {
        signUp("budget@example.org");
        long source=wallet("Bank","SAVINGS",10000);
        long food=category("EXPENSE");
        String body="""
            {"name":"Limit","kind":"MONTHLY","amount":100,"starts":"2025-01-01"}
            """;
        long id=request("POST","budgets",body,201).get("id").asLong();
        request("POST","budgets",body,409);
        request("POST","budgets",body.replace("{","{\"categoryId\":"+food+","),201);
        request("POST","transactions",posting("EXPENSE",food,source,null,"90"),201);
        request("POST","transactions",posting("INCOME",category("INCOME"),source,null,"70"),201);
        var rows=request("GET","budgets?start=2025-01-01&end=2025-01-31","",200);
        assertEquals(2,rows.size());
        money(rows.get(0),"spent","90");
        money(rows.get(0),"remaining","10");
        assertEquals("Near limit",rows.get(1).get("status").asString());
        request("PUT","budgets/"+id,body.replace("2025","2090").replace("100","150"),200);
        money(request("GET","budgets?start=2025-01-01","",200).get(0).get("budget"),"amount","100");
        assertEquals("2024-12-28",com.cashedit.cashedit.service.BudgetService.month(java.time.LocalDate.of(2025,1,2),28).toString());
        signUp("budget-other@example.org");
        request("DELETE","budgets/"+id,"",404);
    }

    @org.springframework.beans.factory.annotation.Autowired
    com.cashedit.cashedit.config.RecurringScheduler scheduler;

    @Test
    void catchUpAndDuplicateProtection() throws Exception {
        signUp("automatic@example.org");
        long account=wallet("Main","SAVINGS",0), category=category("EXPENSE");
        String body="""
            {"title":"Stream","kind":"EXPENSE","accountId":%d,"categoryId":%d,"amount":12.34,
             "paymentMethod":"UPI","automatic":true,"frequency":"MONTHLY","starts":"2024-01-31","ends":"2024-03-31"}
            """.formatted(account,category);
        long id=request("POST","recurring",body,201).get("id").asLong();
        var parallel=java.util.concurrent.CompletableFuture.runAsync(scheduler::process);
        scheduler.process();
        parallel.join();
        var rows=request("GET","recurring/"+id+"/history","",200);
        assertEquals(3,rows.size());
        assertEquals("2024-03-31",rows.get(0).get("scheduledDate").asString());
        assertEquals("2024-02-29",rows.get(1).get("scheduledDate").asString());
        assertEquals("2028-02-29",com.cashedit.cashedit.service.RecurringService.occurrence(
                java.time.LocalDate.of(2024,2,29),"YEARLY",1,4).toString());
        money(request("GET","summary","",200),"expenses","37.02");
        request("DELETE","transactions/"+rows.get(0).get("entryId").asLong(),"",204);
        scheduler.process();
        money(request("GET","summary","",200),"expenses","24.68");
        long manual=request("POST","recurring",body.replace("true","false"),201).get("id").asLong();
        scheduler.process();
        money(request("GET","summary","",200),"expenses","24.68");
        request("POST","recurring/"+manual+"/record","",200);
        money(request("GET","summary","",200),"expenses","37.02");
        request("POST","recurring/"+manual+"/pause","",200);
        request("POST","recurring/"+manual+"/record","",400);
        request("POST","recurring/"+manual+"/resume","",200);
        request("POST","recurring/"+manual+"/cancel","",200);
        signUp("manual-other@example.org");
        request("GET","recurring/"+id+"/history","",404);
        request("POST","recurring/"+id+"/cancel","",404);
    }

    @Test
    void archivingMovesTheDefaultAndRestoringKeepsBalances() throws Exception {
        signUp("archive@example.org");
        long bank=wallet("Bank","SAVINGS",100);
        wallet("Cash","CASH",0);
        String edit="""
            {"name":"Bank","kind":"SAVINGS","opening":100,"archived":%s,"preferred":%s}
            """;
        request("PUT","accounts/"+bank,edit.formatted(true,false),200);
        var accounts=request("GET","accounts","",200);
        assertTrue(accounts.get(0).get("archived").asBoolean());
        assertTrue(accounts.get(1).get("preferred").asBoolean());
        money(request("GET","summary","",200),"netWorth","100");
        var restored=request("PUT","accounts/"+bank,edit.formatted(false,true),200);
        assertTrue(restored.get("preferred").asBoolean());
        assertFalse(restored.get("archived").asBoolean());
        request("DELETE","accounts/"+bank,"",204);
        assertTrue(request("GET","accounts","",200).get(0).get("preferred").asBoolean());
    }
}
