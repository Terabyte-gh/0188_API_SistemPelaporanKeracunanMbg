const { query, closePool } = require('./pool');
const { seedDefaultAdmin } = require('./seedAdmin');

function hoursAgoIso(hours) {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function buildDemoReports() {
  return [
    // 4 Laporan Baru (updated_by_admin_id = NULL, updated_at = NULL)
    {
      nomor_telepon: '081234560101',
      nama_sekolah: 'SDN 1 Yogyakarta',
      kota: 'Yogyakarta',
      waktu_kejadian: hoursAgoIso(3),
      waktu_diterima: hoursAgoIso(2),
      status: 'Laporan Baru',
      updated: false,
    },
    {
      nomor_telepon: '081234560102',
      nama_sekolah: 'SMPN 5 Yogyakarta',
      kota: 'Yogyakarta',
      waktu_kejadian: hoursAgoIso(5),
      waktu_diterima: hoursAgoIso(4),
      status: 'Laporan Baru',
      updated: false,
    },
    {
      nomor_telepon: '081328000201',
      nama_sekolah: 'SDN Percobaan 2 Sleman',
      kota: 'Sleman',
      waktu_kejadian: hoursAgoIso(6),
      waktu_diterima: hoursAgoIso(5),
      status: 'Laporan Baru',
      updated: false,
    },
    {
      nomor_telepon: '081578000301',
      nama_sekolah: 'SMPN 1 Bantul',
      kota: 'Bantul',
      waktu_kejadian: hoursAgoIso(7),
      waktu_diterima: hoursAgoIso(6),
      status: 'Laporan Baru',
      updated: false,
    },

    // 3 Diproses (updated_by_admin_id = adminId, updated_at terisi)
    {
      nomor_telepon: '081234560103',
      nama_sekolah: 'SMAN 3 Yogyakarta',
      kota: 'Yogyakarta',
      waktu_kejadian: hoursAgoIso(12),
      waktu_diterima: hoursAgoIso(11),
      status: 'Diproses',
      updated: true,
      updatedAt: hoursAgoIso(1),
    },
    {
      nomor_telepon: '081328000202',
      nama_sekolah: 'SMPN 1 Depok Sleman',
      kota: 'Sleman',
      waktu_kejadian: hoursAgoIso(15),
      waktu_diterima: hoursAgoIso(14),
      status: 'Diproses',
      updated: true,
      updatedAt: hoursAgoIso(2),
    },
    {
      nomor_telepon: '081794000401',
      nama_sekolah: 'SDN 1 Wates',
      kota: 'Kulon Progo',
      waktu_kejadian: hoursAgoIso(18),
      waktu_diterima: hoursAgoIso(17),
      status: 'Diproses',
      updated: true,
      updatedAt: hoursAgoIso(3),
    },

    // 3 Selesai (tetap tampil di Daftar Laporan, tidak dihitung di Monitoring)
    {
      nomor_telepon: '081234560104',
      nama_sekolah: 'SDN Ungaran 1 Yogyakarta',
      kota: 'Yogyakarta',
      waktu_kejadian: hoursAgoIso(30),
      waktu_diterima: hoursAgoIso(29),
      status: 'Selesai',
      updated: true,
      updatedAt: hoursAgoIso(10),
    },
    {
      nomor_telepon: '081578000302',
      nama_sekolah: 'SDN 1 Bantul',
      kota: 'Bantul',
      waktu_kejadian: hoursAgoIso(36),
      waktu_diterima: hoursAgoIso(35),
      status: 'Selesai',
      updated: true,
      updatedAt: hoursAgoIso(12),
    },
    {
      nomor_telepon: '081794000402',
      nama_sekolah: 'SMPN 1 Wates',
      kota: 'Kulon Progo',
      waktu_kejadian: hoursAgoIso(48),
      waktu_diterima: hoursAgoIso(47),
      status: 'Selesai',
      updated: true,
      updatedAt: hoursAgoIso(20),
    },
  ];
}

async function seedDummyReports({ resetExisting = true } = {}) {
  const admin = await seedDefaultAdmin();

  if (resetExisting) {
    await query('TRUNCATE TABLE laporan RESTART IDENTITY;');
  }

  const demoReports = buildDemoReports();
  for (const item of demoReports) {
    await query(
      `INSERT INTO laporan (
         nomor_telepon,
         nama_sekolah,
         kota,
         waktu_kejadian,
         waktu_diterima,
         status,
         updated_by_admin_id,
         updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8);`,
      [
        item.nomor_telepon,
        item.nama_sekolah,
        item.kota,
        item.waktu_kejadian,
        item.waktu_diterima,
        item.status,
        item.updated ? admin.id_admin : null,
        item.updated ? item.updatedAt : null,
      ]
    );
  }

  const activeCount = demoReports.filter((r) => r.status !== 'Selesai').length;
  const completedCount = demoReports.filter((r) => r.status === 'Selesai').length;

  return {
    totalInserted: demoReports.length,
    activeCount,
    completedCount,
    adminId: admin.id_admin,
  };
}

if (require.main === module) {
  seedDummyReports({ resetExisting: true })
    .then(async (summary) => {
      console.log(
        `Demo reports seeded: total=${summary.totalInserted} (active=${summary.activeCount}, selesai=${summary.completedCount})`
      );
      await closePool();
    })
    .catch(async (err) => {
      console.error('Demo seeder failed:', err.message);
      await closePool();
      process.exit(1);
    });
}

module.exports = {
  seedDummyReports,
  buildDemoReports,
};
