package com.cashedit.cashedit.service;

import com.cashedit.cashedit.dto.Ledger.*;
import com.cashedit.cashedit.repository.FinanceStore;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.*;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
@Transactional(readOnly=true)
public class AnalyticsService {
    public record Bucket(LocalDate dayKey,String kind,Long categoryId,String categoryName,String paymentMethod,
                         long quantity,BigDecimal amount,BigDecimal largest) {}
    public record Trend(LocalDate start, LocalDate end, BigDecimal income, BigDecimal expenses,
                        BigDecimal savings, BigDecimal rate, BigDecimal netWorth, boolean complete) {}
    public record CategoryTotal(long categoryId,long quantity,BigDecimal amount) {}
    public record Report(LocalDate start, LocalDate end, Summary summary, List<Account> accounts,
            List<Bucket> buckets, List<Trend> trend, List<BudgetService.Usage> budgets,
            RecurringService.Schedule commitments, BigDecimal dailyAverage,BigDecimal averageExpense,
            BigDecimal largestExpense, List<Entry> transactions) {}

    private final UserService users;
    private final FinanceStore db;
    private final LedgerService ledger;
    private final BudgetService budgets;
    private final RecurringService recurring;

    public AnalyticsService(UserService users,FinanceStore db,LedgerService ledger,BudgetService budgets,RecurringService recurring){
        this.users=users;
        this.db=db;
        this.ledger=ledger;
        this.budgets=budgets;
        this.recurring=recurring;
    }

    public record Archive(String currency, List<com.cashedit.cashedit.dto.CategoryResponse> categories,
            List<com.cashedit.cashedit.dto.ExpenseResponse> expenses, List<Account> accounts,
            List<Entry> transactions, List<BudgetService.Budget> budgets, List<RecurringService.Rule> recurring) {}

    public Archive archive() {
        var original = users.export();
        long owner = ledger.owner();
        return new Archive(original.currency(), original.categories(), original.expenses(),
                ledger.accounts(owner, ledger.today()),
                db.rows(Entry.class, LedgerService.SELECT + " where e.user_id=? order by e.expense_date desc,e.id desc", owner),
                db.rows(BudgetService.Budget.class, "select * from budgets where user_id=?", owner),
                db.rows(RecurringService.Rule.class, "select * from recurring_rules where user_id=?", owner));
    }

    public List<CategoryTotal> categoryTotals(){
        return db.rows(CategoryTotal.class,"""
            select category_id,count(*) quantity,sum(amount) amount from expenses
            where user_id=? and category_id is not null group by category_id
            """,ledger.owner());
    }

    public Report report(Filter f,boolean export){
        var user=users.current();
        long u=user.getId();
        var today=ledger.today();
        int first=user.getPreferences().monthStart();
        var q=LedgerService.criteria(u,f);
        var buckets=db.rows(Bucket.class,"""
            select e.expense_date day_key,e.kind,e.category_id,c.name category_name,e.payment_method,
              count(*) quantity,sum(e.amount) amount,max(e.amount) largest
            from expenses e left join categories c on e.category_id=c.id and e.user_id=c.user_id
            """+q.sql()+" group by e.expense_date,e.kind,e.category_id,c.name,e.payment_method order by e.expense_date",q.values().toArray());
        var end=f.end()==null?today:f.end();
        var start=f.start()==null?(buckets.isEmpty()?BudgetService.month(end,first):buckets.get(0).dayKey()):f.start();
        FinanceStore.require(!end.isBefore(start)&&end.isBefore(start.plusYears(100)),"Choose a valid period shorter than 100 years.");
        var accounts=ledger.accounts(u,end).stream().filter(a->f.accountId()==null||a.id()==f.accountId()).toList();
        var income=BigDecimal.ZERO;
        var expenses=BigDecimal.ZERO;
        var largest=BigDecimal.ZERO;
        long count=0;
        for(var b:buckets) {
            if(b.kind().equals("INCOME"))income=income.add(b.amount());
            if(b.kind().equals("EXPENSE")){
                expenses=expenses.add(b.amount());
                largest=largest.max(b.largest());
                count+=b.quantity();
            }
        }
        var summary=LedgerService.summarize(income,expenses,accounts,f.accountId());
        long days=ChronoUnit.DAYS.between(start,end.isAfter(today)?today:end)+1;
        var trend=trend(u,first,start,end,buckets,summary.netWorth(),f.accountId());
        var usage=budgets.history(u,start,end).stream().filter(b->b.budget().active())
                .filter(b->f.categoryId()==null||Objects.equals(b.budget().categoryId(),f.categoryId())).toList();
        var schedule=recurring.schedule(u,today,today.plusDays(29),f);
        var transactions=export?db.rows(Entry.class,LedgerService.SELECT+q.sql()+" order by e.expense_date desc,e.id desc",q.values().toArray()):List.<Entry>of();
        return new Report(start,end,summary,accounts,buckets,trend,usage,schedule,
                average(expenses,days),average(expenses,count),largest,transactions);
    }

    private BigDecimal average(BigDecimal n,long d){
        return d<=0?BigDecimal.ZERO:n.divide(BigDecimal.valueOf(d),2,RoundingMode.HALF_UP);
    }

    public record Movement(LocalDate dayKey,BigDecimal delta) {}

    private List<Trend> trend(long u,int first,LocalDate start,LocalDate end,List<Bucket> rows,
                              BigDecimal closing,Long accountId){
        // Actual balances depend on all postings, even when the spending view is filtered.
        long selected=accountId==null?0:accountId;
        var changes=db.rows(Movement.class,"""
            select expense_date day_key,sum(case
                when kind='TRANSFER' and ?=0 then 0
                when kind='INCOME' or destination_id=? then amount else -amount end) delta
            from expenses where user_id=? and expense_date between ? and ?
                and (?=0 or account_id=? or destination_id=?)
            group by expense_date order by expense_date desc
            """,selected,selected,u,start,end,selected,selected,selected);
        var result=new ArrayList<Trend>();
        int i=rows.size()-1,j=0;
        for(var last=end;!last.isBefore(start);){
            var boundary=BudgetService.month(last,first);
            var from=boundary.isBefore(start)?start:boundary;
            var income=BigDecimal.ZERO;
            var expenses=BigDecimal.ZERO;
            while(i>=0&&!rows.get(i).dayKey().isBefore(from)){
                var b=rows.get(i--);
                if(b.kind().equals("INCOME"))income=income.add(b.amount());
                if(b.kind().equals("EXPENSE"))expenses=expenses.add(b.amount());
            }
            var flow=LedgerService.summarize(income,expenses,List.of(),null);
            boolean full=from.equals(boundary)&&last.equals(boundary.plusMonths(1).minusDays(1))&&last.isBefore(ledger.today());
            result.add(new Trend(from,last,income,expenses,flow.savings(),flow.savingsRate(),closing,full));
            while(j<changes.size()&&!changes.get(j).dayKey().isBefore(from))closing=closing.subtract(changes.get(j++).delta());
            last=from.minusDays(1);
        }
        Collections.reverse(result);
        return result;
    }
}
