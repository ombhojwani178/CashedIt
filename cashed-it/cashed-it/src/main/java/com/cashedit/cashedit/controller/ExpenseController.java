
package com.cashedit.cashedit.controller;

import com.cashedit.cashedit.dto.ExpenseRequest;
import com.cashedit.cashedit.dto.ExpenseResponse;
import com.cashedit.cashedit.service.ExpenseService;
import jakarta.validation.constraints.Positive;
import jakarta.validation.Valid;
import java.net.URI;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ExpenseService expenseService;

    public ExpenseController(
            ExpenseService expenseService) {

        this.expenseService = expenseService;
    }

    @PostMapping
    public ResponseEntity<ExpenseResponse> createExpense(
            @Valid @RequestBody ExpenseRequest request) {

        ExpenseResponse response =
                expenseService.createExpense(request);

        URI location = URI.create(
                "/api/expenses/" + response.id()
        );

        return ResponseEntity.created(location)
                .body(response);
    }

    @GetMapping
    public ResponseEntity<List<ExpenseResponse>> getExpenses(

            @RequestParam(
                    name = "categoryId",
                    required = false)
            @Positive Long categoryId,

            @RequestParam(
                    name = "startDate",
                    required = false)
            @DateTimeFormat(
                    iso = DateTimeFormat.ISO.DATE)
            LocalDate startDate,

            @RequestParam(
                    name = "endDate",
                    required = false)
            @DateTimeFormat(
                    iso = DateTimeFormat.ISO.DATE)
            LocalDate endDate) {

        if (categoryId != null &&
                (startDate != null || endDate != null)) {

            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Use either categoryId or a date range.");
        }

        if (categoryId != null) {

            return ResponseEntity.ok(
                    expenseService.getExpensesByCategory(
                            categoryId)
            );
        }

        if (startDate != null || endDate != null) {

            return ResponseEntity.ok(
                    expenseService.getExpensesByDateRange(
                            startDate, endDate)
            );
        }

        return ResponseEntity.ok(
                expenseService.getAllExpenses()
        );
    }

    @GetMapping("/{id}")
    public ResponseEntity<ExpenseResponse> getExpenseById(
            @PathVariable("id") @Positive Long id) {

        return ResponseEntity.ok(
                expenseService.getExpenseById(id)
        );
    }

    @PutMapping("/{id}")
    public ResponseEntity<ExpenseResponse> updateExpense(
            @PathVariable("id") @Positive Long id,
            @Valid @RequestBody ExpenseRequest request) {

        return ResponseEntity.ok(
                expenseService.updateExpense(id, request)
        );
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteExpense(
            @PathVariable("id") @Positive Long id) {

        expenseService.deleteExpense(id);

        return ResponseEntity.noContent().build();
    }
}
