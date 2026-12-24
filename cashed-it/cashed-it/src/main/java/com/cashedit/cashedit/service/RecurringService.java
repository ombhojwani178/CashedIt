package com.cashedit.cashedit.service;

import com.cashedit.cashedit.dto.Ledger.*;
import com.cashedit.cashedit.repository.FinanceStore;
import static com.cashedit.cashedit.repository.FinanceStore.*;
import jakarta.validation.constraints.*;
import java.math.*;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
@Transactional(readOnly=true)
public class RecurringService {
    public record Form(@NotBlank @Size(max=100) String title,
            @NotNull @Positive @Digits(integer=10,fraction=2) BigDecimal amount,
            @NotNull @Pattern(regexp="INCOME|EXPENSE") String kind,@NotNull Long accountId,@NotNull Long categoryId,
            @NotNull @Pattern(regexp="UPI|CASH|DEBIT_CARD|CREDIT_CARD|NET_BANKING|BANK_TRANSFER|OTHER") String paymentMethod,
            @Size(max=500) String description,
            @NotNull @Pattern(regexp="DAILY|WEEKLY|MONTHLY|QUARTERLY|YEARLY|CUSTOM") String frequency,
            @Min(1) @Max(3650) Integer everyDays,@NotNull LocalDate starts,LocalDate ends,Boolean automatic) {}
    public record Rule(long id,String title,BigDecimal amount,String kind,long accountId,long categoryId,
                       String paymentMethod,String description,String frequency,int everyDays,LocalDate starts,
                       LocalDate ends,LocalDate nextDate,LocalDate lastDate,boolean automatic,boolean paused,boolean cancelled) {
        public boolean running(){return !paused&&!cancelled&&nextDate!=null;}
        public BigDecimal yearly() {
            return switch(frequency) {
                case "YEARLY" -> amount;
                case "MONTHLY" -> amount.multiply(BigDecimal.valueOf(12));
                case "QUARTERLY" -> amount.multiply(BigDecimal.valueOf(4));
                case "WEEKLY" -> amount.multiply(BigDecimal.valueOf(52));
                default -> amount.multiply(BigDecimal.valueOf(365)).divide(BigDecimal.valueOf(everyDays),2,RoundingMode.HALF_UP);
            };
        }
    }
    public record Due(long id,long userId) {}
    public record Payment(LocalDate scheduledDate,Long entryId,String title,BigDecimal amount) {}
    public record Upcoming(long id,String title,BigDecimal amount,String kind,LocalDate date,boolean automatic) {}
    public record Schedule(List<Rule> rules,BigDecimal monthly,BigDecimal annual,List<Upcoming> upcoming) {}
    private final LedgerService ledger;
    private final FinanceStore db;

    public RecurringService(LedgerService ledger,FinanceStore db) {
        this.ledger=ledger;
        this.db=db;
    }

    // Anchor every calculation to the initial date, never to a February adjustment.
    public static LocalDate occurrence(LocalDate anchor,String frequency,int days,long index) {
        return switch(frequency) {
            case "MONTHLY" -> anchor.plusMonths(index);
            case "QUARTERLY" -> anchor.plusMonths(index*3);
            case "YEARLY" -> anchor.plusYears(index);
            case "WEEKLY" -> anchor.plusWeeks(index);
            default -> anchor.plusDays(index*days);
        };
    }

    private static LocalDate next(LocalDate start,String frequency,int days,LocalDate earliest,LocalDate end) {
        long lo=0,hi=1;
        while(occurrence(start,frequency,days,hi).isBefore(earliest))hi*=2;
        while(lo<hi){
            long mid=(lo+hi)/2;
            if(occurrence(start,frequency,days,mid).isBefore(earliest))lo=mid+1;
            else hi=mid;
        }
        LocalDate date=occurrence(start,frequency,days,lo);
        return end!=null&&date.isAfter(end)?null:date;
    }

    Rule rule(long u,long id) {
        return db.one(Rule.class,"select * from recurring_rules where user_id=? and id=?",u,id);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Rule save(Long id,Form f) {
        long u=ledger.owner();
        db.lock(u);
        ledger.checkLinks(u,new Input(f.title(),f.amount(),f.kind(),f.starts(),f.description(),
                f.categoryId(),f.accountId(),null,f.paymentMethod()));
        require(f.ends()==null||!f.ends().isBefore(f.starts()),"End date must follow the start.");
        require(!f.frequency().equals("CUSTOM")||f.everyDays()!=null,"Choose an interval.");
        int days=f.frequency().equals("CUSTOM")?f.everyDays():1;
        boolean auto=Boolean.TRUE.equals(f.automatic());
        if(id==null)id=db.insert("""
            insert into recurring_rules(title,amount,kind,account_id,category_id,payment_method,description,
              frequency,every_days,starts,ends,next_date,automatic,paused,user_id)
            values(?,?,?,?,?,?,?,?,?,?,?,?,?,false,?)
            """,f.title().strip(),f.amount(),f.kind(),f.accountId(),f.categoryId(),f.paymentMethod(),f.description(),
                f.frequency(),days,f.starts(),f.ends(),f.starts(),auto,u);
        else {
            var old=rule(u,id);
            require(!old.cancelled(),"Cancelled rules cannot change.");
            var earliest=old.lastDate()==null?f.starts():old.lastDate().plusDays(1);
            if(old.nextDate()!=null&&old.nextDate().isAfter(earliest)&&old.starts().equals(f.starts())
                    &&old.frequency().equals(f.frequency())&&old.everyDays()==days) earliest=old.nextDate();
            LocalDate scheduled=next(f.starts(),f.frequency(),days,earliest,f.ends());
            db.change("""
                update recurring_rules set title=?,amount=?,kind=?,account_id=?,category_id=?,payment_method=?,
                  description=?,frequency=?,every_days=?,starts=?,ends=?,next_date=?,automatic=? where user_id=? and id=?
                """,f.title().strip(),f.amount(),f.kind(),f.accountId(),f.categoryId(),f.paymentMethod(),f.description(),
                    f.frequency(),days,f.starts(),f.ends(),scheduled,auto,u,id);
        }
        return rule(u,id);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Rule action(long id,String action) {
        long u=ledger.owner();
        db.lock(u);
        var r=rule(u,id);
        require(!r.cancelled(),"Already cancelled.");
        switch(action) {
            case "cancel" -> db.change("update recurring_rules set cancelled=true,next_date=null where id=? and user_id=?",id,u);
            case "pause" -> db.change("update recurring_rules set paused=true where id=? and user_id=?",id,u);
            case "resume" -> {
                require(r.paused(),"Rule is already running.");
                var earliest=r.lastDate()!=null&&!r.lastDate().isBefore(ledger.today())?r.lastDate().plusDays(1):ledger.today();
                db.change("update recurring_rules set paused=false,next_date=? where id=? and user_id=?",
                        next(r.starts(),r.frequency(),r.everyDays(),earliest,r.ends()),id,u);
            }
            case "record" -> {
                require(r.running()&&!r.nextDate().isAfter(ledger.today())&&!r.automatic(),"Only due manual payments can be posted.");
                record(u,r);
            }
            default -> throw missing();
        }
        return rule(u,id);
    }

    public List<Due> due() {
        return db.rows(Due.class,"""
            select id,user_id from recurring_rules where automatic=true and paused=false and cancelled=false
              and next_date<=? order by next_date
            """,ledger.today());
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public void catchUp(Due due) {
        db.lock(due.userId());
        Rule r=rule(due.userId(),due.id());
        for(int i=0;i<100 && r.running()&&r.automatic()&&!r.nextDate().isAfter(ledger.today());i++){
            record(due.userId(),r);
            r=rule(due.userId(),due.id());
        }
    }

    private void record(long u,Rule r) {
        LocalDate d=r.nextDate();
        var entry=new Input(r.title(),r.amount(),r.kind(),d,r.description(),r.categoryId(),r.accountId(),null,r.paymentMethod());
        long id=ledger.post(u,null,entry);
        db.change("insert into occurrences(rule_id,user_id,scheduled_date,entry_id) values(?,?,?,?)",r.id(),u,d,id);
        db.change("update recurring_rules set last_date=?,next_date=? where user_id=? and id=?",
                d,next(r.starts(),r.frequency(),r.everyDays(),d.plusDays(1),r.ends()),u,r.id());
    }

    public List<Payment> history(long id) {
        long u=ledger.owner();
        rule(u,id);
        return db.rows(Payment.class,"""
            select o.scheduled_date,o.entry_id,e.title,e.amount from occurrences o left join expenses e
              on e.id=o.entry_id and e.user_id=o.user_id where o.user_id=? and o.rule_id=? order by o.scheduled_date desc
            """,u,id);
    }

    public Schedule list(LocalDate start,LocalDate end) {
        return schedule(ledger.owner(),start==null?ledger.today():start,end==null?ledger.today().plusDays(29):end,null);
    }

    public Schedule schedule(long owner,LocalDate from,LocalDate end,Filter filter) {
        require(!end.isBefore(from)&&!end.isAfter(from.plusYears(2)),"Select up to two years of commitments.");
        var rows=db.rows(Rule.class,"select * from recurring_rules where user_id=? order by next_date,id",owner);
        var upcoming=new ArrayList<Upcoming>();
        var annual=BigDecimal.ZERO;
        var selected=new ArrayList<Rule>();
        for(var r:rows){
            if(filter!=null && ((filter.accountId()!=null&&r.accountId()!=filter.accountId())
                    ||(filter.categoryId()!=null&&r.categoryId()!=filter.categoryId())
                    ||(filter.kind()!=null&&!r.kind().equals(filter.kind()))
                    ||(filter.paymentMethod()!=null&&!r.paymentMethod().equals(filter.paymentMethod()))))continue;
            selected.add(r);
            if(!r.running())continue;
            if(r.kind().equals("EXPENSE"))annual=annual.add(r.yearly());
            LocalDate d=r.nextDate();
            if(d.isBefore(from))d=next(r.starts(),r.frequency(),r.everyDays(),from,r.ends());
            while(d!=null&&!d.isAfter(end)){
                upcoming.add(new Upcoming(r.id(),r.title(),r.amount(),r.kind(),d,r.automatic()));
                d=next(r.starts(),r.frequency(),r.everyDays(),d.plusDays(1),r.ends());
            }
        }
        upcoming.sort(Comparator.comparing(Upcoming::date));
        return new Schedule(selected,annual.divide(BigDecimal.valueOf(12),2,RoundingMode.HALF_UP),annual,upcoming);
    }
}
