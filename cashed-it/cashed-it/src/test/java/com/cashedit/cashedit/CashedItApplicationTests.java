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
        assertEquals(0, request("GET", "categories", "", 200).size());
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
        assertEquals(1, export.get("categories").size());
        assertFalse(export.toString().contains("password"));
        var counts = request("GET", "users/me/statistics", "", 200);
        assertEquals(1, counts.get("transactions").asInt());
        assertEquals(1, counts.get("categories").asInt());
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
        if (expected == 201 && !path.startsWith("auth/")) {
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
}
