package com.cashedit.cashedit.service;

import com.cashedit.cashedit.repository.FinanceStore;
import static com.cashedit.cashedit.repository.FinanceStore.*;
import jakarta.validation.constraints.*;
import java.math.*;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
@Transactional(readOnly=true)
public class BudgetService {
    public record Input(@NotBlank @Size(max=80) String name,@NotNull @Positive @Digits(integer=14,fraction=2) BigDecimal amount,
            Long categoryId,@NotNull LocalDate starts,LocalDate ends,
            @NotNull @Pattern(regexp="MONTHLY|ONCE") String kind,@Size(max=300) String description,Boolean active) {}
    public record Budget(long id,String name,BigDecimal amount,Long categoryId,LocalDate starts,LocalDate ends,
                         String kind,String description,boolean active) {}
    public record Usage(Budget budget,LocalDate start,LocalDate end,BigDecimal spent,BigDecimal remaining,
                        BigDecimal exceeded,BigDecimal percent,long daysRemaining,BigDecimal daily,
                        BigDecimal projected,String status) {}
    public record Spend(LocalDate dayKey,Long categoryId,BigDecimal amount) {}
    private final FinanceStore db;
    private final UserService users;
    private final LedgerService ledger;

    public BudgetService(FinanceStore db,UserService users,LedgerService ledger) {
        this.db=db;
        this.users=users;
        this.ledger=ledger;
    }

    public static LocalDate month(LocalDate date,int first) {
        LocalDate start=date.withDayOfMonth(first);
        return start.isAfter(date)?start.minusMonths(1):start;
    }

    private Budget get(long u,long id) {
        return db.one(Budget.class,"select * from budgets where user_id=? and id=?",u,id);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Budget save(Long id,Input body) {
        var user=users.current();
        long u=user.getId();
        db.lock(u);
        boolean monthly=body.kind().equals("MONTHLY"), active=!Boolean.FALSE.equals(body.active());
        int first=user.getPreferences().monthStart();
        var start=monthly?month(body.starts(),first):body.starts();
        var end=monthly?null:body.ends();
        require(monthly || (end!=null&&!end.isBefore(start)),"Choose a valid end date.");
        if(body.categoryId()!=null && db.count("select count(*) from categories where user_id=? and id=? and kind='EXPENSE'",u,body.categoryId())==0)
            throw missing();
        if(id!=null) {
            Budget old=get(u,id);
            if(old.kind().equals("MONTHLY")) {
                var current=month(ledger.today(),old.starts().getDayOfMonth());
                require(old.ends()==null,"Historical limits are read-only.");
                require(!start.isBefore(current),"Changes must apply to the current or a future month.");
                if(old.starts().isBefore(start)){
                    db.change("update budgets set ends=? where user_id=? and id=?",start.minusDays(1),u,id);
                    id=null;
                }
            }
        }
        if(active && db.count("""
                select count(*) from budgets where user_id=? and active=true and id<>?
                and coalesce(category_id,0)=? and starts<=? and (ends is null or ends>=?)
                """,u,id==null?0:id,body.categoryId()==null?0:body.categoryId(),
                end==null?LocalDate.of(9999,12,31):end,start)>0)
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT,
                    "This period already has a budget for that scope.");
        if(id==null) id=db.insert("""
                insert into budgets(name,amount,category_id,starts,ends,kind,description,active,user_id)
                values(?,?,?,?,?,?,?,?,?)
                """,body.name().strip(),body.amount(),body.categoryId(),start,end,body.kind(),body.description(),active,u);
        else db.change("update budgets set name=?,amount=?,category_id=?,starts=?,ends=?,kind=?,description=?,active=? where user_id=? and id=?",
                body.name().strip(),body.amount(),body.categoryId(),start,end,body.kind(),body.description(),active,u,id);
        return get(u,id);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public void delete(long id) {
        long u=ledger.owner();
        db.lock(u);
        var b=get(u,id);
        var current=month(ledger.today(),Math.min(28,b.starts().getDayOfMonth()));
        if(b.kind().equals("MONTHLY")&&b.starts().isBefore(current)) {
            require(b.ends()==null,"Historical limits are read-only.");
            db.change("update budgets set ends=? where user_id=? and id=?",current.minusDays(1),u,id);
        } else db.change("delete from budgets where user_id=? and id=?",u,id);
    }

    public List<Usage> list(LocalDate from,LocalDate until) {
        var user=users.current();
        var first=from==null?month(ledger.today(),user.getPreferences().monthStart()):from;
        return history(user.getId(),first,until==null?first.plusMonths(1).minusDays(1):until);
    }

    public List<Usage> history(long u,LocalDate from,LocalDate until) {
        require(!from.isAfter(until)&&until.isBefore(from.plusYears(100)),"Invalid budget period.");
        var rows=db.rows(Budget.class,"select * from budgets where user_id=? and starts<=? and (ends is null or ends>=?) order by starts,id",u,until,from);
        if(rows.isEmpty())return List.of();
        LocalDate low=from.minusMonths(1), high=until.plusMonths(1);
        for(var b:rows)if(b.kind().equals("ONCE")){
            if(low.isAfter(b.starts()))low=b.starts();
            if(high.isBefore(b.ends()))high=b.ends();
        }
        var spending=db.rows(Spend.class,"""
            select expense_date day_key, category_id,sum(amount) amount from expenses
            where user_id=? and kind='EXPENSE' and expense_date between ? and ? group by expense_date,category_id
            """,u,low,high);
        var result=new ArrayList<Usage>();
        for(var b:rows) {
            boolean monthly=b.kind().equals("MONTHLY");
            var start=monthly && b.starts().isBefore(from)?month(from,b.starts().getDayOfMonth()):b.starts();
            while(!start.isAfter(until)&&(b.ends()==null||!start.isAfter(b.ends()))) {
                var end=monthly?start.plusMonths(1).minusDays(1):b.ends();
                if(b.ends()!=null&&end.isAfter(b.ends()))end=b.ends();
                BigDecimal spent=BigDecimal.ZERO;
                for(var s:spending)if(!s.dayKey().isBefore(start)&&!s.dayKey().isAfter(end)
                        &&(b.categoryId()==null||b.categoryId().equals(s.categoryId())))spent=spent.add(s.amount());
                result.add(calculate(b,start,end,spent,ledger.today()));
                if(!monthly)break;
                start=start.plusMonths(1);
            }
        }
        return result;
    }

    public static Usage calculate(Budget b,LocalDate start,LocalDate end,BigDecimal spent,LocalDate now) {
        long length=ChronoUnit.DAYS.between(start,end)+1;
        long elapsed=Math.max(0,Math.min(length,ChronoUnit.DAYS.between(start,now)+1));
        long left=Math.min(length,Math.max(0,ChronoUnit.DAYS.between(now,end)+1));
        var remaining=b.amount().subtract(spent);
        var pct=spent.movePointRight(2).divide(b.amount(),2,RoundingMode.DOWN);
        String status=pct.compareTo(BigDecimal.valueOf(70))<0?"Healthy":pct.compareTo(BigDecimal.valueOf(90))<0?
                "Caution":spent.compareTo(b.amount())<0?"Near limit":spent.compareTo(b.amount())==0?"Exhausted":"Exceeded";
        return new Usage(b,start,end,spent,remaining.max(BigDecimal.ZERO),remaining.negate().max(BigDecimal.ZERO),pct,left,
                left==0?BigDecimal.ZERO:remaining.max(BigDecimal.ZERO).divide(BigDecimal.valueOf(left),2,RoundingMode.DOWN),
                elapsed==0?null:spent.multiply(BigDecimal.valueOf(length)).divide(BigDecimal.valueOf(elapsed),2,RoundingMode.HALF_UP),status);
    }
}
