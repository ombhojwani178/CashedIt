package com.cashedit.cashedit.service;

import com.cashedit.cashedit.dto.Ledger.*;
import com.cashedit.cashedit.repository.FinanceStore;
import static com.cashedit.cashedit.repository.FinanceStore.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import java.math.*;
import java.time.*;
import java.util.*;
import static java.math.BigDecimal.ZERO;

@Service
@Transactional(readOnly=true)
public class LedgerService {
    private final FinanceStore db;
    private final UserService users;
    private final Clock clock;

    public LedgerService(FinanceStore db, UserService users, Clock clock) {
        this.db=db;
        this.users=users;
        this.clock=clock;
    }

    public long owner() { return users.current().getId(); }
    public LocalDate today() { return LocalDate.now(clock); }

    // A transfer is one record with two equal and opposite postings.
    public List<Account> accounts(long owner, LocalDate asOf) {
        return db.rows(Account.class, """
            select a.*, a.opening+coalesce(p.delta,0) balance,
              case when a.kind='CREDIT_CARD' then greatest(0,-a.opening-coalesce(p.delta,0)) else 0 end outstanding,
              coalesce(p.income,0) income, coalesce(p.spending,0) spending, coalesce(p.movements,0) movements
            from financial_accounts a left join (
              select account_id, sum(delta) delta, count(*) movements,
                sum(case when kind='INCOME' then delta else 0 end) income,
                sum(case when kind='EXPENSE' then -delta else 0 end) spending
              from (
                select account_id,kind,case when kind='INCOME' then amount else -amount end delta
                  from expenses where user_id=? and expense_date<=?
                union all
                select destination_id,kind,amount from expenses
                  where user_id=? and kind='TRANSFER' and expense_date<=?
              ) postings group by account_id
            ) p on a.id=p.account_id
            where a.user_id=? order by a.id
            """,owner,asOf,owner,asOf,owner);
    }

    public List<Account> accounts() { return accounts(owner(),today()); }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Account saveAccount(Long id, AccountInput a) {
        long u=owner();
        db.lock(u);
        boolean card=a.kind().equals("CREDIT_CARD");
        require(!card || (a.creditLimit()!=null && a.billingDay()!=null && a.dueDay()!=null
                && a.opening().signum()>=0), "Enter card limit, billing and due days, and non-negative opening debt.");
        require(!a.name().matches(".*(?:[0-9][ -]?){12,}.*"),"Use a nickname, never a card or account number.");
        if (id!=null && db.count("select count(*) from financial_accounts where user_id=? and id=?",u,id)==0)
            throw missing();
        if (id!=null && db.count("select count(*) from financial_accounts where user_id=? and id=? and kind<>?",u,id,a.kind())>0)
            require(!hasHistory(u,id),"Account type cannot change after posting.");
        if (id!=null && a.archived()) {
            require(db.count("select count(*) from recurring_rules where user_id=? and account_id=? and cancelled=false and next_date is not null",u,id)==0,
                    "Move or cancel recurring rules before archiving this account.");
        }
        boolean preferred=!a.archived() && (a.preferred() ||
                db.count("select count(*) from financial_accounts where user_id=? and preferred=true",u)==0);
        if (preferred) db.change("update financial_accounts set preferred=null where user_id=? and preferred=true",u);
        Object[] values={a.name().strip(),a.kind(),card ? a.opening().negate() : a.opening(),
                a.description(), Objects.requireNonNullElse(a.colour(),"#80968a"), Objects.requireNonNullElse(a.icon(),"Wallet"),
                a.archived(),preferred ? true : null,card ? a.creditLimit():null,card ? a.billingDay():null,card ? a.dueDay():null,u};
        if(id==null) id=db.insert("""
            insert into financial_accounts(name,kind,opening,description,colour,icon,archived,preferred,
              credit_limit,billing_day,due_day,user_id) values(?,?,?,?,?,?,?,?,?,?,?,?)
            """,values);
        else {
            Object[] args=Arrays.copyOf(values,13);
            args[12]=id;
            db.change("""
              update financial_accounts set name=?,kind=?,opening=?,description=?,colour=?,icon=?,archived=?,
                preferred=?,credit_limit=?,billing_day=?,due_day=? where user_id=? and id=?
              """,args);
        }
        ensureDefault(u);
        long saved=id;
        return accounts(u,today()).stream().filter(row->row.id()==saved).findFirst().orElseThrow();
    }

    private boolean hasHistory(long u,long id) {
        return db.count("select count(*) from expenses where user_id=? and (account_id=? or destination_id=?)",u,id,id)>0;
    }

    private void ensureDefault(long u) {
        if(db.count("select count(*) from financial_accounts where user_id=? and preferred=true",u)==0)
            db.change("update financial_accounts set preferred=true where user_id=? and archived=false order by id limit 1",u);
    }

    public long defaultAccount(long u) {
        db.lock(u);
        if(db.count("select count(*) from financial_accounts where user_id=?",u)==0)
            return db.insert("insert into financial_accounts(user_id,name,kind,opening,colour,icon,preferred) values(?,'Cash','CASH',0,'#80968a','Wallet',true)",u);
        require(db.count("select count(*) from financial_accounts where user_id=? and preferred=true",u)>0,"Restore or create an account.");
        return db.count("select id from financial_accounts where user_id=? and preferred=true",u);
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public void deleteAccount(long id) {
        long u=owner();
        db.lock(u);
        require(!hasHistory(u,id),"Archive an account with history.");
        if(db.change("delete from financial_accounts where id=? and user_id=?",id,u)==0) throw missing();
        ensureDefault(u);
    }

    public void checkLinks(long u, Input i) {
        checkAccount(u,i.accountId());
        if ("TRANSFER".equals(i.kind())) {
            require(i.destinationId()!=null && !i.accountId().equals(i.destinationId()) && i.categoryId()==null,
                    "Choose two different accounts and no category.");
            checkAccount(u,i.destinationId());
        } else {
            require(i.categoryId()!=null && i.destinationId()==null,"Choose a matching category.");
            if(db.count("select count(*) from categories where user_id=? and id=? and kind=?",u,i.categoryId(),i.kind())==0)
                throw missing();
        }
    }

    private void checkAccount(long u,long id) {
        if(db.count("select count(*) from financial_accounts where user_id=? and id=? and archived=false",u,id)==0)
            throw missing();
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Entry record(Long id, Input i) {
        long u=owner();
        db.lock(u);
        long saved=post(u,id,i);
        return entry(u,saved);
    }

    long post(long u,Long id,Input i) {
        require(!i.date().isAfter(today()),"Use a recurring rule for future dates.");
        checkLinks(u,i);
        if(id==null) return db.insert("""
            insert into expenses(title,amount,kind,expense_date,description,category_id,account_id,destination_id,
              payment_method,user_id,created_at,updated_at) values(?,?,?,?,?,?,?,?,?,?,current_timestamp,current_timestamp)
            """,i.title().strip(),i.amount(),i.kind(),i.date(),i.description(),i.categoryId(),i.accountId(),i.destinationId(),i.paymentMethod(),u);
        if(db.change("""
            update expenses set title=?,amount=?,kind=?,expense_date=?,description=?,category_id=?,account_id=?,
              destination_id=?,payment_method=?,updated_at=current_timestamp where user_id=? and id=?
            """,i.title().strip(),i.amount(),i.kind(),i.date(),i.description(),i.categoryId(),i.accountId(),i.destinationId(),
                i.paymentMethod(),u,id)==0) throw missing();
        return id;
    }

    @Transactional(isolation=Isolation.READ_COMMITTED)
    public void delete(long id) {
        long u=owner();
        db.lock(u);
        if(db.change("delete from expenses where user_id=? and id=?",u,id)==0) throw missing();
    }

    static final String SELECT="""
        select e.*,e.expense_date as `date`,c.name category_name from expenses e
        left join categories c on c.id=e.category_id and c.user_id=e.user_id
        """;

    public Entry entry(long u,long id) {
        return db.one(Entry.class,SELECT+" where e.user_id=? and e.id=?",u,id);
    }

    record Criteria(String sql,List<Object> values) {}
    static Criteria criteria(long u,Filter f) {
        String where=" where e.user_id=?";
        var args=new ArrayList<Object>();
        args.add(u);
        require(f.start()==null || f.end()==null || !f.end().isBefore(f.start()),"Invalid date range.");
        if(f.start()!=null){ where+=" and e.expense_date>=?"; args.add(f.start()); }
        if(f.end()!=null){ where+=" and e.expense_date<=?"; args.add(f.end()); }
        if(f.accountId()!=null){ where+=" and (e.account_id=? or e.destination_id=?)"; args.add(f.accountId()); args.add(f.accountId()); }
        if(f.categoryId()!=null){ where+=" and e.category_id=?"; args.add(f.categoryId()); }
        if(f.kind()!=null){ where+=" and e.kind=?"; args.add(f.kind()); }
        if(f.paymentMethod()!=null){ where+=" and e.payment_method=?"; args.add(f.paymentMethod()); }
        if(f.search()!=null && !f.search().isBlank()){
            where+=" and lower(concat(e.title,' ',coalesce(e.description,''),' ',coalesce(c.name,''))) like ?";
            args.add("%"+f.search().toLowerCase(Locale.ROOT)+"%");
        }
        return new Criteria(where,args);
    }

    public Page list(Filter f,int page,int size,String sort) {
        require(page>=0 && size>=1 && size<=100,"Invalid page.");
        var q=criteria(owner(),f);
        String order=switch(sort) {
            case "oldest" -> "expense_date asc,id asc";
            case "highest" -> "amount desc,id desc";
            case "lowest" -> "amount asc,id desc";
            default -> "expense_date desc,id desc";
        };
        long total=db.count("select count(*) from expenses e left join categories c on c.id=e.category_id and c.user_id=e.user_id"
                +q.sql(),q.values().toArray());
        q.values().add(size);
        q.values().add((long)page*size);
        return new Page(db.rows(Entry.class,SELECT+q.sql()+" order by e."+order.replace(",id",",e.id")+" limit ? offset ?",
                q.values().toArray()),total,page,size);
    }

    public record Totals(BigDecimal income, BigDecimal spending) {}
    public Summary summary(Filter f) {
        long u=owner();
        var q=criteria(u,f);
        var totals=db.one(Totals.class,"""
            select coalesce(sum(case when e.kind='INCOME' then amount else 0 end),0) income,
            coalesce(sum(case when e.kind='EXPENSE' then amount else 0 end),0) spending
            from expenses e left join categories c on c.id=e.category_id and c.user_id=e.user_id
            """+q.sql(),q.values().toArray());
        return summarize(totals.income(),totals.spending(),accounts(u,Objects.requireNonNullElse(f.end(),today())),f.accountId());
    }

    public static Summary summarize(BigDecimal income,BigDecimal spending,List<Account> accounts,Long selected) {
        BigDecimal assets=ZERO,liabilities=ZERO,cards=ZERO;
        for(var account:accounts) {
            if(selected!=null && account.id()!=selected) continue;
            assets=assets.add(account.balance().max(ZERO));
            liabilities=liabilities.add(account.balance().negate().max(ZERO));
            cards=cards.add(account.outstanding());
        }
        var flow=income.subtract(spending);
        return new Summary(income,spending,flow,assets,liabilities,assets.subtract(liabilities),flow,
                income.signum()==0 ? null : flow.movePointRight(2).divide(income,2,RoundingMode.HALF_UP),cards);
    }
}
