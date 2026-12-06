// 📱 통신비 🟢 전체 승인 — 실패 분류 계약 테스트 — `node _tests/air-batch.test.js`
//   12/7: 리로들리 거절(통신사 비활성 등)은 그 나라만 건너뛰고 계속, 잔액 부족 문구만 멈춘다.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'settle.html'), 'utf8');
const m = html.match(/function airFailKind\(why\) \{[\s\S]*?\n  \}/);
assert.ok(m, 'airFailKind 를 settle.html 에서 찾지 못함');
const ctx = {}; vm.runInNewContext(m[0] + '; this.airFailKind = airFailKind;', ctx);
const k = ctx.airFailKind;
// 서버(rf airtime.service) 실제 문구
assert.strictEqual(k('리로들리가 요청을 거절함 — 캐시 환불됨'), 'reject');
assert.strictEqual(k('The specified operator (Vodacom South Africa) is currently disabled'), 'reject');
assert.strictEqual(k('리로들리 송금 실패 — 캐시 환불됨'), 'fail');
assert.strictEqual(k('리로들리 실패 확정 — 캐시 환불됨'), 'fail');
assert.strictEqual(k('INSUFFICIENT_BALANCE'), 'balance');
assert.strictEqual(k('리로들리 잔액 부족'), 'balance');
assert.strictEqual(k(''), 'fail');
assert.strictEqual(k(undefined), 'fail');
// 루프 쪽: 거절 나라 건너뛰기·연속 3나라 멈춤·잔액 멈춤 코드가 들어 있다
assert.ok(/rejectedCc\.has\(w\.countryCode/.test(html), '거절 나라 건너뛰기 없음');
assert.ok(/rejectRun >= 3/.test(html), '연속 거절 3번 멈춤 없음');
assert.ok(/kind === 'balance'/.test(html), '잔액 부족 멈춤 없음');
assert.ok(/if \(w\.heldAt \|\| !canSendOf\(w\)\) return false/.test(html), '보류 건 제외 없음');
// 시뮬레이션: ZA 거절 뒤 ZA 는 안 보내고 NG 는 보낸다
function simulate(queue, results) {
  const rejectedCc = new Set(); let rejectRun = 0, stopped = ''; const sent = [], skipped = [];
  for (const w of queue) {
    if (stopped) break;
    if (rejectedCc.has(w.cc)) { skipped.push(w.id); continue; }
    sent.push(w.id); const why = results[w.id];
    if (why == null) { rejectRun = 0; continue; }
    const kind = k(why);
    if (kind === 'balance') { stopped = 'balance'; break; }
    if (kind === 'reject') { if (!rejectedCc.has(w.cc)) { rejectedCc.add(w.cc); rejectRun++; } if (rejectRun >= 3) { stopped = 'reject3'; } continue; }
    rejectRun = 0;
  }
  return { sent, skipped, stopped };
}
let r = simulate([{ id: 'za1', cc: 'ZA' }, { id: 'za2', cc: 'ZA' }, { id: 'ng1', cc: 'NG' }, { id: 'za3', cc: 'ZA' }, { id: 'ph1', cc: 'PH' }],
  { za1: '리로들리가 요청을 거절함 — 캐시 환불됨' });
assert.deepStrictEqual(r, { sent: ['za1', 'ng1', 'ph1'], skipped: ['za2', 'za3'], stopped: '' });
r = simulate([{ id: 'a', cc: 'ZA' }, { id: 'b', cc: 'NG' }, { id: 'c', cc: 'PH' }, { id: 'd', cc: 'ID' }],
  { a: '거절', b: '거절', c: '거절' });
assert.strictEqual(r.stopped, 'reject3'); assert.deepStrictEqual(r.sent, ['a', 'b', 'c']);
r = simulate([{ id: 'a', cc: 'NG' }, { id: 'b', cc: 'PH' }], { a: 'insufficient balance' });
assert.deepStrictEqual(r, { sent: ['a'], skipped: [], stopped: 'balance' });
console.log('air-batch.test.js OK');
