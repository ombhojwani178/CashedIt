import test from "node:test";
import assert from "node:assert/strict";
import {period,periodSeries,inPeriod,initials,passwordIssue,passwordStrength} from "../src/account.js";
import {categoryCsv,csvFor,formatDate} from "../src/finance.js";

test("financial months include their first day and exclude the next start", () => {
  const range = period({monthStart:28},0,"2024-03-02");
  assert.equal(range.start,"2024-02-28");
  assert.equal(range.end,"2024-03-28");
  const items = inPeriod(["2024-02-27","2024-02-28","2024-02-29","2024-03-28"]
    .map(expenseDate => ({expenseDate,amount:2.56})),range);
  assert.equal(items.length,2);
  const series = periodSeries(items,range);
  assert.equal(series.length,29);
  assert.equal(series[1].cents,256);
});
test("week and year boundaries respect account settings", () => {
  const p = {dashboardRange:"week",weekStart:"sunday"};
  assert.equal(period(p,0,"2025-01-01").start,"2024-12-29");
  assert.equal(period({...p,weekStart:"monday"},0,"2025-01-01").start,"2024-12-30");
  assert.equal(period({monthStart:7},0,"2025-01-01").start,"2024-12-07");
});
test("dates, initials and password validation", () => {
  assert.equal(initials(" Alex  M Sharma "), "AS");
  assert.equal(initials("Alex"), "A");
  assert.equal(formatDate("2026-12-24","mdy"),"12/24/2026");
  const values = {currentPassword:"a".repeat(13),newPassword:"b".repeat(13),confirmPassword:"b".repeat(13)};
  assert.equal(passwordStrength("a".repeat(25)), 1);
  assert.ok(passwordStrength("bright rain over mountains") > 2);
  assert.equal(passwordIssue(values),"");
  assert.match(passwordIssue({...values,newPassword:"é".repeat(37)}),/UTF/);
  assert.match(passwordIssue({...values,confirmPassword:""}),/match/);
});
test("both CSV writers quote untrusted formulas, separators and quotes", () => {
  for (const value of ["=2+2"," +1","-2","@test","\tcmd","\nTest","＝2"]) {
    assert.ok(categoryCsv([{id:1,name:value}]).includes("'" + value));
    assert.ok(csvFor([{title:value,amount:1}]).includes("'" + value));
  }
  assert.ok(categoryCsv([{id:1,name:'A,"B"'}]).includes('"A,""B"""'));
});
