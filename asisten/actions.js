// Validasi dan ringkasan aksi tulis asisten. Murni: tidak menyentuh DOM atau Firebase.
// Keputusan keamanan ada di sini dan di aturan Firestore; ringkasan kartu dibuat dari argumen yang sudah divalidasi.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PERAN = ['owner', 'admin', 'respondent'];
const AKSI_USER = ['tambah', 'ubah_peran', 'hapus'];

const tolak = reason => ({ ok: false, reason });

export function validateAction(name, args = {}, ctx) {
  if (name === 'kelola_user') return validasiUser(args, ctx);
  if (name === 'atur_pegawai') {
    if (!ctx.instansi.includes(args.instansi)) return tolak('instansi tidak dikenal: ' + args.instansi);
    if (args.total !== undefined && !(Number.isInteger(args.total) && args.total > 0)) return tolak('jumlah pegawai harus bilangan bulat positif');
    return { ok: true, args };
  }
  if (name === 'hapus_riwayat_uji') {
    if (typeof args.judul !== 'string' || !args.judul.trim()) return tolak('judul naskah wajib diisi');
    return { ok: true, args: { judul: args.judul.trim().slice(0, 160) } };
  }
  return tolak('aksi tidak dikenal: ' + name);
}

function validasiUser(args, ctx) {
  if (!AKSI_USER.includes(args.aksi)) return tolak('aksi harus tambah, ubah_peran, atau hapus');
  const email = String(args.email || '').trim().toLowerCase();
  if (!EMAIL.test(email)) return tolak('email tidak valid');
  if (email === ctx.myEmail) return tolak('tidak boleh mengubah atau menghapus akun sendiri');
  const peran = args.peran;
  if (args.aksi !== 'hapus' && !PERAN.includes(peran)) return tolak('peran harus owner, admin, atau respondent');
  if (ctx.role !== 'owner') {
    if (args.aksi === 'hapus' || args.aksi === 'ubah_peran') {
      if (ctx.targetRole && ctx.targetRole !== 'respondent') return tolak('Admin hanya dapat mengelola akun respondent');
    }
    if (args.aksi !== 'hapus' && peran !== 'respondent') return tolak('Admin hanya dapat menetapkan peran respondent');
  }
  return { ok: true, args: { aksi: args.aksi, email, ...(peran ? { peran } : {}) } };
}

const LABEL = { tambah: 'Tambah', ubah_peran: 'Ubah peran', hapus: 'Hapus' };

export function describeAction(name, args = {}) {
  if (name === 'kelola_user') {
    const peran = args.peran ? ` sebagai ${args.peran}` : '';
    return `${LABEL[args.aksi]} akun ${args.email}${peran}`;
  }
  if (name === 'atur_pegawai') return `Atur jumlah pegawai ${args.instansi} menjadi ${args.total ?? '(tanpa total)'}`;
  if (name === 'hapus_riwayat_uji') return `Hapus naskah "${args.judul}" dari riwayat uji`;
  return name;
}
