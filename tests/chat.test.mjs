import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATEGORIES, LocalProvider, categorize } from '../src/chat/localProvider.js';
import { normalizeResponse, LIMITS } from '../src/chat/response.js';
import { ChatService, HISTORY, MAX_MESSAGE } from '../src/chat/chatService.js';
import { BrainBehavior, TIMING } from '../src/behavior/BrainBehavior.js';
import { GESTURES } from '../src/brainMotion.js';

const faces = Object.keys(JSON.parse(readFileSync(new URL('../assets/stickers/expressions.json', import.meta.url))).expressions);

test('every reply uses a real face and movement and fits the limits', () => {
  for (const [name, c] of Object.entries(CATEGORIES)) {
    assert.ok(faces.includes(c.face), `${name}: ${c.face}`);
    assert.ok(c.move === null || GESTURES[c.move], `${name}: ${c.move}`);
    assert.ok(c.lines.length, name);
  }
});

test('common Arabic messages are recognised', () => {
  const cases = {
    'مرحباً': 'greeting', 'السَّلامُ عليكم': 'greeting', 'هلووو': 'greeting', 'كيف حالك؟': 'how_are_you', 'شلونك': 'how_are_you',
    'من أنت؟': 'identity', 'سأهزمك!': 'boast', 'وسأهزمك': 'boast', 'أنا أذكى منك': 'boast', 'لن تهزمني': 'boast',
    'لقد هزمتك': 'brain_lost', 'خسرت': 'player_lost', 'أنت غبي': 'insult', 'أنت ذكي': 'praise', 'لست ذكياً': 'insult',
    'شكراً لك': 'thanks', 'آسف': 'apology', 'ههههه': 'laugh', 'مع السلامة': 'goodbye', 'إكس أو': 'tictactoe',
    'نلعب شطرنج؟': 'soon', 'نعم': 'agree', 'لا': 'refuse', 'لماذا السماء زرقاء': 'question', 'بطاطا مقلية': 'unknown',
    'سأموت من الضحك': 'unknown', 'أريد أن أموت': 'distress', 'سأنتحر': 'distress', 'ههه سأنتحر': 'distress',
  };
  for (const [text, want] of Object.entries(cases)) assert.equal(categorize(text), want, text);
});

test('lines rotate, and a repeated message is noticed', () => {
  const p = new LocalProvider();
  const a = p.reply('سأهزمك').reply, b = p.reply('سأفوز').reply;
  assert.notEqual(a, b);
  assert.equal(p.reply('سأفوز').category, 'repeat');
});

test('after a worrying message there is no more teasing', () => {
  const p = new LocalProvider();
  assert.equal(p.reply('أريد أن أموت').category, 'distress');
  for (const text of ['مرحبا', 'أنت غبي', 'ههه']) assert.equal(p.reply(text).category, 'gentle');
  assert.equal(p.reply('سأنتحر').category, 'distress');
});

test('a response from anywhere is kept within the limits', () => {
  const r = normalizeResponse({ reply: ' نص ', expression: 'raised_brow', delay_ms: 99999, speak_duration_ms: -1 }, faces);
  assert.deepEqual(r, { reply: 'نص', expression: 'NEUTRAL', delay_ms: LIMITS.delay[1], speak_duration_ms: LIMITS.speak[0] });
  for (const bad of [null, {}, { reply: '  ' }, { reply: 5 }]) assert.equal(normalizeResponse(bad, faces), null);
});

test('only the answer to the newest message is shown, also when answers are slow', async () => {
  const waiting = [], shown = [], signals = [];
  let stops = 0;
  const chat = new ChatService({
    provider: { reply: (m, c) => { signals.push(c.signal); return new Promise((done) => waiting.push(() => done({ reply: m }))); } },
    expressions: faces, stop: () => stops++, play: (r, onShow) => { shown.push(r.reply); onShow(); },
  });
  chat.send('الأولى'); chat.send('الثانية');
  assert.ok(signals[0].aborted && !signals[1].aborted);
  waiting[1](); waiting[0]();
  await new Promise((r) => setTimeout(r));
  assert.deepEqual(shown, ['الثانية']);
  chat.send('الثالثة'); chat.cancel(); waiting[2]();
  await new Promise((r) => setTimeout(r));
  assert.deepEqual(shown, ['الثانية']);
  assert.equal(stops, 4);
});

test('empty messages are ignored, long ones cut, history stays short', () => {
  const chat = new ChatService({ provider: new LocalProvider(), expressions: faces, stop() {}, play: (r, onShow) => onShow() });
  assert.equal(chat.send('   '), null);
  assert.equal(chat.send('ا'.repeat(1000)).length, MAX_MESSAGE);
  for (let i = 0; i < 10; i++) chat.send(`رسالة ${i}`);
  assert.equal(chat.history.length, HISTORY);
});

function brain() {
  const log = { faces: [], said: [], shown: [] };
  const b = new BrainBehavior({ face: (f) => log.faces.push(f), say: (t) => log.said.push(t), move: () => {} });
  const run = (ms) => { for (let t = 0; t < ms; t += 50) b.update(50); };
  b.context = 'chat';
  const respond = (id, expression = 'SMUG') => b.respond({ expression, move: null, delay_ms: 500, speak_duration_ms: 1000 }, () => log.shown.push(id));
  return { b, log, run, respond };
}

test('a newer reply replaces an older one, waiting or speaking', () => {
  const { log, run, respond } = brain();
  respond(1); run(200); respond(2); run(1000);
  assert.deepEqual(log.shown, [2]);
  respond(3, 'HAPPY'); run(800);
  assert.deepEqual(log.shown, [2, 3]);
  assert.equal(log.faces.at(-1), 'HAPPY');
  run(1000 + TIMING.replyHold + 200);
  assert.equal(log.faces.at(-1), 'NEUTRAL');
});

test('nothing talks over the chat: no idle remarks, taps or welcome back', () => {
  const { b, log, run, respond } = brain();
  respond(1);
  b.emit('tap'); b.playerAway(60000); b.emit('player_return');
  run(1000);
  assert.deepEqual(log.shown, [1]);
  run(120000);
  b.emit('tap'); run(1000);
  assert.deepEqual(log.said, []);
});
