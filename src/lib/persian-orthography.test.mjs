import assert from "node:assert/strict";
import test from "node:test";
import { normalizePersianOrthography } from "./persian-orthography.mjs";

test("normalizes Arabic-form letters and invisible direction marks in Persian text", () => {
  const raw = "گواراترين زندگى، رها كردن تكلّف‏ها (تجمّلات) است.";
  assert.equal(
    normalizePersianOrthography(raw),
    "گواراترین زندگی، رها کردن تکلف‌ها (تجملات) است.",
  );
});

test("uses Persian half-spaces for prefixes, suffixes, and honorifics", () => {
  assert.equal(
    normalizePersianOrthography("من نمى توانم اين كتاب ها را بخوانم؛ امیرالمؤمنین علی علیه السلام"),
    "من نمی‌توانم این کتاب‌ها را بخوانم؛ امیرالمؤمنین علی علیه‌السلام",
  );
});

test("normalizes punctuation spacing and is idempotent", () => {
  const normalized = normalizePersianOrthography("متن  ،  ادامه ?");
  assert.equal(normalized, "متن، ادامه؟");
  assert.equal(normalizePersianOrthography(normalized), normalized);
});
