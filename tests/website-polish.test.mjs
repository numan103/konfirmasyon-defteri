import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('auth gate offers password visibility toggle and clear access note', () => {
  assert.ok(html.includes('id="au-pass-toggle"'));
  assert.ok(html.includes('class="auth-note"'));
  assert.ok(html.includes('Hesap oluşturmak ücretsizdir. Eğitim paketleri ve ek erişimler ayrıca belirtilir.'));
});

test('home subtitle is role-aware', () => {
  assert.ok(html.includes("Yönetici görünümü — tüm modüller ve paneller açık."));
  assert.ok(html.includes("Hesabınla giriş yaptın — ilgili bölümlerin tamamı açık."));
});

test('member empty states use proper Turkish copy', () => {
  assert.ok(html.includes('İşlem kanalı için giriş yap. Son 7 günde yeni paylaşım yok.'));
  assert.ok(html.includes('Henüz paylaşım yok.'));
});
