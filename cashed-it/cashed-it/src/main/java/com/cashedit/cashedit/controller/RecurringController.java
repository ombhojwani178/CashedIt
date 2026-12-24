package com.cashedit.cashedit.controller;

import com.cashedit.cashedit.service.RecurringService;
import com.cashedit.cashedit.service.RecurringService.*;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import org.springframework.web.bind.annotation.*;
import static org.springframework.http.HttpStatus.CREATED;

@RestController
@RequestMapping("/api/recurring")
public class RecurringController {
    private final RecurringService rules;
    public RecurringController(RecurringService rules) { this.rules=rules; }

    @GetMapping
    public Schedule schedule(@RequestParam(required=false) LocalDate start,@RequestParam(required=false) LocalDate end) {
        return rules.list(start,end);
    }
    @PostMapping @ResponseStatus(CREATED)
    public Rule create(@Valid @RequestBody Form body) {return rules.save(null,body);}
    @PutMapping("/{id}")
    public Rule edit(@PathVariable long id,@Valid @RequestBody Form body) {return rules.save(id,body);}
    @PostMapping("/{id}/{action}")
    public Rule action(@PathVariable long id,@PathVariable String action){return rules.action(id,action);}
    @GetMapping("/{id}/history")
    public List<Payment> history(@PathVariable long id){return rules.history(id);}
}
