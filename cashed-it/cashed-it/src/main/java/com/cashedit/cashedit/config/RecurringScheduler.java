package com.cashedit.cashedit.config;

import com.cashedit.cashedit.service.RecurringService;
import org.springframework.scheduling.annotation.*;
import org.springframework.stereotype.Component;

@Component
@EnableScheduling
public class RecurringScheduler {
    private final RecurringService rules;
    public RecurringScheduler(RecurringService rules) { this.rules=rules; }

    @Scheduled(fixedDelayString="${cashed.interval:60000}",initialDelayString="${cashed.delay:5000}")
    public void process() {
        for(var due:rules.due()) {
            try { rules.catchUp(due); }
            catch(RuntimeException e) {
                org.slf4j.LoggerFactory.getLogger(getClass()).warn("Rule {} deferred ({})",due.id(),e.getClass().getSimpleName());
            }
        }
    }
}
