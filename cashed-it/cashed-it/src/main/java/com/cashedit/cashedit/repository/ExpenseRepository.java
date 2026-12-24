
package com.cashedit.cashedit.repository;

import com.cashedit.cashedit.entity.Expense;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.repository.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface ExpenseRepository
        extends Repository<Expense, Long> {
    long countByUserId(Long userId);
    Expense save(Expense expense);
    void delete(Expense expense);

    @EntityGraph(attributePaths = "category")
    List<Expense> findByUserIdAndCategory_IdOrderByExpenseDateDescIdDesc(Long userId, Long categoryId);

    @EntityGraph(attributePaths = "category")
    List<Expense> findByUserIdAndExpenseDateBetweenOrderByExpenseDateDescIdDesc(Long userId,
            LocalDate startDate,
            LocalDate endDate);

    @EntityGraph(attributePaths = "category")
    List<Expense> findByUserIdOrderByExpenseDateDescIdDesc(Long userId);

    @EntityGraph(attributePaths = "category")
    Optional<Expense> findByIdAndUserId(Long id, Long userId);

    boolean existsByCategory_IdAndUserId(Long categoryId, Long userId);
}
