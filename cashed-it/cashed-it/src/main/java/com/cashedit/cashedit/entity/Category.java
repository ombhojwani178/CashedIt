package com.cashedit.cashedit.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "categories", uniqueConstraints = {@UniqueConstraint(columnNames = {"user_id", "kind", "name"}), @UniqueConstraint(columnNames = {"id","user_id"})})
public class Category {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, updatable = false)
    private User user;

    public User getUser() { return user; }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private long id;

    @Column(nullable = false,length = 50)
    private String name;
    private String kind = "EXPENSE";
    public String getKind() { return kind; }
    public void setKind(String kind) { this.kind = kind; }

    public Category(){

    }
    public Category(String name, User user){
        this.user = user;
        this.name = name;
    }
    public long getId(){
        return id;
    }
    public String getName(){
        return name;
    }

    public void setName(String name){
        this.name = name;
    }

}
