package com.cashedit.cashedit.controller;

import java.time.LocalDate;
import java.util.List;
import com.cashedit.cashedit.service.BudgetService;
import com.cashedit.cashedit.service.BudgetService.*;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;
import static org.springframework.http.HttpStatus.*;

@RestController
@RequestMapping("/api/budgets")
public class BudgetController {
    private final BudgetService service;
    public BudgetController(BudgetService service){ this.service=service; }

    @GetMapping
    public List<Usage> list(@RequestParam(required=false) LocalDate start,@RequestParam(required=false) LocalDate end){
        return service.list(start,end);
    }

    @PostMapping @ResponseStatus(CREATED)
    public Budget create(@Valid @RequestBody Input body){return service.save(null,body);}

    @PutMapping("/{id}")
    public Budget edit(@PathVariable long id,@Valid @RequestBody Input body){return service.save(id,body);}

    @DeleteMapping("/{id}") @ResponseStatus(NO_CONTENT)
    public void delete(@PathVariable long id){service.delete(id);}
}
