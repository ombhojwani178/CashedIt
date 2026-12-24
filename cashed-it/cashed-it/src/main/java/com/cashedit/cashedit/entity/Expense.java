package com.cashedit.cashedit.entity;
//Two entities, Category and Expense to represent the two tables
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@org.hibernate.annotations.SQLRestriction("kind = 'EXPENSE'")
@Table(name="expenses")

//Which table in DB
public class Expense {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, updatable = false)
    private User user;

    public User getUser() { return user; }

    @Id
    @GeneratedValue(strategy=GenerationType.IDENTITY)
    private long id;

    @Column(nullable = false,length = 100)
    private String title;

    //12 digits, 2 digits after decimal
    @Column(nullable = false,precision = 12,scale=2)
    private BigDecimal amount;

    @Column(length=500)
    private String description;

    @Column(name="expense_date",nullable = false)
    private LocalDate expenseDate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name="category_id")
    private Category category;

    private Long accountId;
    private Long destinationId;
    private String kind = "EXPENSE";
    private String paymentMethod = "OTHER";
    private java.time.LocalDateTime createdAt;
    private java.time.LocalDateTime updatedAt;
    public void setAccountId(Long id) { accountId = id; }

    @PrePersist
    void created() { createdAt = updatedAt = java.time.LocalDateTime.now(); }

    @PreUpdate
    void updated() { updatedAt = java.time.LocalDateTime.now(); }

    public Expense(){

    }

    public Category getCategory() {
        return category;
    }

    public void setCategory(Category category) {
        this.category = category;
    }

    public LocalDate getExpenseDate() {
        return expenseDate;
    }

    public void setExpenseDate(LocalDate expenseDate) {
        this.expenseDate = expenseDate;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public long getId() {
        return id;
    }

    public Expense(String title, BigDecimal amount,
                   String description, LocalDate expenseDate,
                   Category category) {

        this.user = category.getUser();
        this.title = title;
        this.amount = amount;
        this.description = description;
        this.expenseDate = expenseDate;
        this.category = category;
    }

}
