import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAction, describeAction } from '../actions.js';

const owner = { role: 'owner', myEmail: 'owner1@example.com', instansi: ['Dinas A'], targetRole: null };
const admin = { role: 'admin', myEmail: 'peneliti@example.com', instansi: ['Dinas A'], targetRole: null };

test('kelola_user tambah: email dinormalkan ke huruf kecil dan peran sah diterima', () => {
  const r = validateAction('kelola_user', { aksi: 'tambah', email: '  Budi@Example.COM ', peran: 'respondent' }, owner);
  assert.deepEqual(r, { ok: true, args: { aksi: 'tambah', email: 'budi@example.com', peran: 'respondent' } });
});
test('kelola_user: email tidak valid ditolak', () => {
  assert.equal(validateAction('kelola_user', { aksi: 'tambah', email: 'bukan-email', peran: 'respondent' }, owner).ok, false);
});
test('kelola_user: peran di luar daftar ditolak', () => {
  assert.equal(validateAction('kelola_user', { aksi: 'tambah', email: 'a@b.co', peran: 'superuser' }, owner).ok, false);
});
test('kelola_user: Admin hanya boleh mengelola respondent', () => {
  assert.equal(validateAction('kelola_user', { aksi: 'tambah', email: 'a@b.co', peran: 'admin' }, admin).ok, false);
  assert.equal(validateAction('kelola_user', { aksi: 'tambah', email: 'a@b.co', peran: 'respondent' }, admin).ok, true);
  assert.equal(validateAction('kelola_user', { aksi: 'hapus', email: 'a@b.co' }, { ...admin, targetRole: 'admin' }).ok, false);
});
test('kelola_user: tidak boleh mengubah atau menghapus akun sendiri', () => {
  assert.equal(validateAction('kelola_user', { aksi: 'hapus', email: 'OWNER1@example.com' }, { ...owner, targetRole: 'owner' }).ok, false);
  assert.equal(validateAction('kelola_user', { aksi: 'ubah_peran', email: 'owner1@example.com', peran: 'admin' }, owner).ok, false);
});
test('atur_pegawai: instansi harus dikenal dan angka bulat positif', () => {
  assert.equal(validateAction('atur_pegawai', { instansi: 'Dinas Z', total: 10 }, owner).ok, false);
  assert.equal(validateAction('atur_pegawai', { instansi: 'Dinas A', total: -3 }, owner).ok, false);
  assert.equal(validateAction('atur_pegawai', { instansi: 'Dinas A', total: 120 }, owner).ok, true);
});
test('hapus_riwayat_uji: judul wajib dan tidak kosong', () => {
  assert.equal(validateAction('hapus_riwayat_uji', { judul: '' }, owner).ok, false);
  assert.equal(validateAction('hapus_riwayat_uji', { judul: 'Naskah X' }, owner).ok, true);
});
test('nama aksi tak dikenal ditolak', () => {
  assert.equal(validateAction('hapus_semua', {}, owner).ok, false);
});
test('describeAction: ringkasan kartu memuat aksi, target, dan peran dari argumen', () => {
  const t = describeAction('kelola_user', { aksi: 'tambah', email: 'budi@example.com', peran: 'respondent' });
  assert.match(t, /Tambah/); assert.match(t, /budi@example\.com/); assert.match(t, /respondent/);
  assert.match(describeAction('atur_pegawai', { instansi: 'Dinas A', total: 120 }), /120/);
  assert.match(describeAction('hapus_riwayat_uji', { judul: 'Naskah X' }), /Naskah X/);
});
