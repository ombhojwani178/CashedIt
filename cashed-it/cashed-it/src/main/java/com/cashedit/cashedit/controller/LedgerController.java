package com.cashedit.cashedit.controller;

import com.cashedit.cashedit.dto.Ledger.*;
import com.cashedit.cashedit.service.LedgerService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.*;
import static org.springframework.http.HttpStatus.*;

@RestController
@RequestMapping("/api")
public class LedgerController {
    private final LedgerService ledger;
    public LedgerController(LedgerService ledger) { this.ledger=ledger; }

    @GetMapping("/accounts")
    public List<Account> accounts(){ return ledger.accounts(); }

    @PostMapping("/accounts") @ResponseStatus(CREATED)
    public Account create(@Valid @RequestBody AccountInput body){ return ledger.saveAccount(null,body); }

    @PutMapping("/accounts/{id}")
    public Account update(@PathVariable Long id,@Valid @RequestBody AccountInput body){ return ledger.saveAccount(id,body); }

    @DeleteMapping("/accounts/{id}") @ResponseStatus(NO_CONTENT)
    public void remove(@PathVariable Long id){ ledger.deleteAccount(id); }

    @GetMapping("/transactions")
    public Page transactions(@ModelAttribute Filter filter,@RequestParam(defaultValue="0") int page,
            @RequestParam(defaultValue="20") int size,@RequestParam(defaultValue="newest") String sort){
        return ledger.list(filter,page,size,sort);
    }

    @GetMapping("/transactions/{id}")
    public Entry get(@PathVariable long id){ return ledger.entry(ledger.owner(),id); }

    @PostMapping("/transactions") @ResponseStatus(CREATED)
    public Entry create(@Valid @RequestBody Input body){ return ledger.record(null,body); }

    @PutMapping("/transactions/{id}")
    public Entry update(@PathVariable Long id,@Valid @RequestBody Input body){ return ledger.record(id,body); }

    @DeleteMapping("/transactions/{id}") @ResponseStatus(NO_CONTENT)
    public void delete(@PathVariable Long id){ ledger.delete(id); }

    @GetMapping("/summary")
    public Summary summary(@ModelAttribute Filter filter){ return ledger.summary(filter); }
}
