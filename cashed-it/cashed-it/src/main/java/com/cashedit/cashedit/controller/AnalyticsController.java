package com.cashedit.cashedit.controller;

import com.cashedit.cashedit.dto.Ledger.Filter;
import com.cashedit.cashedit.service.AnalyticsService;
import com.cashedit.cashedit.service.AnalyticsService.*;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class AnalyticsController {
    private final AnalyticsService analytics;
    public AnalyticsController(AnalyticsService analytics){this.analytics=analytics;}

    @GetMapping("/analytics")
    public Report analytics(@ModelAttribute Filter filter){return analytics.report(filter,false);}

    @GetMapping("/reports")
    public Report report(@ModelAttribute Filter filter){return analytics.report(filter,true);}

    @GetMapping("/categories/totals")
    public List<CategoryTotal> totals(){return analytics.categoryTotals();}
}
