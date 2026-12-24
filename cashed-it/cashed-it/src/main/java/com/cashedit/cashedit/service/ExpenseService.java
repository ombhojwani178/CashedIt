
package com.cashedit.cashedit.service;

import com.cashedit.cashedit.dto.ExpenseRequest;
import com.cashedit.cashedit.dto.ExpenseResponse;
import com.cashedit.cashedit.entity.Category;
import com.cashedit.cashedit.entity.Expense;
import com.cashedit.cashedit.mapper.ExpenseMapper;
import com.cashedit.cashedit.repository.CategoryRepository;
import com.cashedit.cashedit.repository.ExpenseRepository;
import java.time.LocalDate;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional(readOnly = true)
public class ExpenseService {

    private final LedgerService ledger;
    private final UserService users;
    private final ExpenseRepository expenseRepository;
    private final CategoryRepository categoryRepository;

    public ExpenseService(UserService users, LedgerService ledger,
            ExpenseRepository expenseRepository,
            CategoryRepository categoryRepository) {

        this.expenseRepository = expenseRepository;
        this.users = users;
        this.ledger = ledger;
        this.categoryRepository = categoryRepository;
    }

    // CREATE

    @Transactional
    public ExpenseResponse createExpense(
            ExpenseRequest request) {

        Category category =
                findCategory(request.categoryId());

        Expense expense =
                ExpenseMapper.toEntity(request, category);

        expense.setAccountId(ledger.defaultAccount(category.getUser().getId()));
        Expense savedExpense =
                expenseRepository.save(expense);

        return ExpenseMapper.toResponse(savedExpense);
    }

    // READ ALL

    public List<ExpenseResponse> getAllExpenses() {

        return expenseRepository
                .findByUserIdOrderByExpenseDateDescIdDesc(users.current().getId())
                .stream()
                .map(ExpenseMapper::toResponse)
                .toList();
    }

    // READ BY ID

    public ExpenseResponse getExpenseById(Long id) {

        Expense expense = findExpense(id);

        return ExpenseMapper.toResponse(expense);
    }

    // UPDATE

    @Transactional
    public ExpenseResponse updateExpense(
            Long id,
            ExpenseRequest request) {

        Expense expense = findExpense(id);

        Category category =
                findCategory(request.categoryId());

        ExpenseMapper.updateEntity(
                expense,
                request,
                category
        );

        return ExpenseMapper.toResponse(expense);
    }

    // DELETE

    @Transactional
    public void deleteExpense(Long id) {

        Expense expense = findExpense(id);

        expenseRepository.delete(expense);
    }

    // FILTER BY CATEGORY

    public List<ExpenseResponse> getExpensesByCategory(
            Long categoryId) {

        Category category = findCategory(categoryId);

        return expenseRepository
                .findByUserIdAndCategory_IdOrderByExpenseDateDescIdDesc(category.getUser().getId(), categoryId)
                .stream()
                .map(ExpenseMapper::toResponse)
                .toList();
    }

    // FILTER BY DATE RANGE

    public List<ExpenseResponse> getExpensesByDateRange(
            LocalDate startDate,
            LocalDate endDate) {

        if (startDate == null || endDate == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Both dates are required"
            );
        }

        if (startDate.isAfter(endDate)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Start date cannot be after end date"
            );
        }

        return expenseRepository
                .findByUserIdAndExpenseDateBetweenOrderByExpenseDateDescIdDesc(users.current().getId(),
                        startDate, endDate)
                .stream()
                .map(ExpenseMapper::toResponse)
                .toList();
    }

    // PRIVATE ENTITY RETRIEVAL HELPERS

    private Expense findExpense(Long id) {

        return expenseRepository.findByIdAndUserId(id, users.current().getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Expense not found with ID: " + id));
    }

    private Category findCategory(Long categoryId) {

        return categoryRepository.findByIdAndUserId(categoryId, users.current().getId()).filter(c -> c.getKind().equals("EXPENSE"))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Category not found with ID: " + categoryId));
    }

}
