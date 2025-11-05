// index.js
const express = require('express');
const cors = require('cors');
const db = require('./db'); // Veritabanı bağlantımızı içe aktardık
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware'ler
app.use(cors()); // CORS'u etkinleştir
app.use(express.json()); // Gelen JSON verilerini işle

// === AUTHENTICATION (KİMLİK DOĞRULAMA) YOLLARI ===

// 1. KAYIT OL (REGISTER)
app.post('/auth/register', async (req, res) => {
  try {
    const { kullanici_adi, sifre, rol } = req.body;

    // Rolün geçerli olup olmadığını kontrol et
    const gecerliRoller = ['admin', 'boya_iscisi', 'iplik_iscisi'];
    if (!gecerliRoller.includes(rol)) {
      return res.status(400).json({ message: 'Geçersiz rol tipi.' });
    }

    // Şifreyi hash'le
    const salt = await bcrypt.genSalt(10);
    const sifreHash = await bcrypt.hash(sifre, salt);

    // Yeni kullanıcıyı veritabanına ekle
    const yeniKullanici = await db.query(
      "INSERT INTO kullanicilar (kullanici_adi, sifre, rol) VALUES ($1, $2, $3) RETURNING id, kullanici_adi, rol",
      [kullanici_adi, sifreHash, rol]
    );

    res.status(201).json(yeniKullanici.rows[0]);

  } catch (err) {
    console.error(err.message);
    // 23505: PostgreSQL'de 'unique constraint violation' hata kodu (kullanıcı adı zaten var)
    if (err.code === '23505') {
        return res.status(400).json({ message: 'Bu kullanıcı adı zaten alınmış.' });
    }
    res.status(500).send('Sunucu Hatası');
  }
});

// 2. GİRİŞ YAP (LOGIN)
app.post('/auth/login', async (req, res) => {
  try {
    const { kullanici_adi, sifre } = req.body;

    // Kullanıcıyı bul
    const kullaniciSorgu = await db.query(
      "SELECT * FROM kullanicilar WHERE kullanici_adi = $1",
      [kullanici_adi]
    );

    if (kullaniciSorgu.rows.length === 0) {
      return res.status(401).json({ message: 'Geçersiz kullanıcı adı veya şifre.' });
    }

    const kullanici = kullaniciSorgu.rows[0];

    // Şifreyi doğrula
    const sifreDogruMu = await bcrypt.compare(sifre, kullanici.sifre);

    if (!sifreDogruMu) {
      return res.status(401).json({ message: 'Geçersiz kullanıcı adı veya şifre.' });
    }

    // JWT Token oluştur
    const payload = {
      kullanici: {
        id: kullanici.id,
        rol: kullanici.rol
      }
    };

    const token = jwt.sign(
      payload,
      process.env.JWT_SECRET,
      { expiresIn: '1h' } // Token 1 saat geçerli olsun
    );

    res.json({ token });

  } catch (err) {
    console.error(err.message);
    res.status(500).send('Sunucu Hatası');
  }
});

// index.js

// ... (const express = ...'dan 'app.use(express.json());' satırına kadar olan kısım aynı)

// === AUTHENTICATION (KİMLİK DOĞRULAMA) YOLLARI ===
// ... (app.post('/auth/register', ...) ve app.post('/auth/login', ...) yolları burada kalacak)


// ==========================================================
// === AUTHORIZATION (YETKİLENDİRME) MIDDLEWARE'LERİ ===
// ==========================================================

// 1. Middleware: Token Doğrulama (Giriş yapmış mı?)
const auth = (req, res, next) => {
  // Token'ı header'dan alıyoruz. React'tan 'x-auth-token' başlığı ile göndereceğiz.
  const token = req.header('x-auth-token');

  // Token yoksa
  if (!token) {
    return res.status(401).json({ message: 'Token yok, yetkilendirme reddedildi.' });
  }

  // Token varsa, doğrula
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Doğrulanmış kullanıcı bilgisini (payload) request objesine ekle
    // Artık tüm korumalı yollar 'req.kullanici' objesine erişebilecek
    req.kullanici = decoded.kullanici; // { id: 1, rol: 'admin' }
    next(); // Bir sonraki işleme (endpoint'e) geç
  } catch (err) {
    res.status(401).json({ message: 'Token geçerli değil.' });
  }
};

// 2. Middleware: Rol Yetkilendirme (Doğru rolde mi?)
// Bu fonksiyon, içine ['admin', 'boya_iscisi'] gibi bir dizi alan ve
// geriye bir middleware fonksiyonu döndüren bir yapıdır.
const authorize = (roller) => {
  return (req, res, next) => {
    // 'auth' middleware'inden gelen req.kullanici.rol'ü kontrol et
    if (!roller.includes(req.kullanici.rol)) {
      // Eğer kullanıcının rolü, izin verilen roller listesinde yoksa:
      return res.status(403).json({ message: 'Bu işlemi yapmaya yetkiniz yok.' });
    }
    // Yetkisi varsa, bir sonraki işleme geç
    next();
  };
};

// ==========================================================
// === KORUMALI API YOLLARI (CRUD İŞLEMLERİ) ===
// ==========================================================

// --- BOYA YOLLARI ---
// Bu yollara sadece 'boya_iscisi' ve 'admin' erişebilmeli
const boyaYetkisi = ['boya_iscisi', 'admin'];

// Tüm boyaları getir
app.get('/api/boyalar', [auth, authorize(boyaYetkisi)], async (req, res) => {
  try {
    const tumBoyalar = await db.query("SELECT * FROM boyalar ORDER BY id DESC");
    res.json(tumBoyalar.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Sunucu Hatası');
  }
});

// Yeni boya ekle
app.post('/api/boyalar', [auth, authorize(boyaYetkisi)], async (req, res) => {
  try {
    const { boya_adi, stok_miktari_kg } = req.body;
    const yeniBoya = await db.query(
      "INSERT INTO boyalar (boya_adi, stok_miktari_kg) VALUES ($1, $2) RETURNING *",
      [boya_adi, stok_miktari_kg]
    );
    res.status(201).json(yeniBoya.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Sunucu Hatası');
  }
});

// Boya güncelle
app.put('/api/boyalar/:id', [auth, authorize(boyaYetkisi)], async (req, res) => {
  try {
    const { id } = req.params;
    const { boya_adi, stok_miktari_kg } = req.body;
    const guncelBoya = await db.query(
      "UPDATE boyalar SET boya_adi = $1, stok_miktari_kg = $2, son_guncelleme = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *",
      [boya_adi, stok_miktari_kg, id]
    );

    if (guncelBoya.rows.length === 0) {
      return res.status(404).json({ message: 'Boya bulunamadı.' });
    }
    res.json(guncelBoya.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Sunucu Hatası');
  }
});

// Boya sil
app.delete('/api/boyalar/:id', [auth, authorize(boyaYetkisi)], async (req, res) => {
  try {
    const { id } = req.params;
    const silmeSorgusu = await db.query("DELETE FROM boyalar WHERE id = $1 RETURNING *", [id]);

    if (silmeSorgusu.rows.length === 0) {
      return res.status(404).json({ message: 'Boya bulunamadı.' });
    }
    res.json({ message: 'Boya başarıyla silindi.' });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Sunucu Hatası');
  }
});


// --- İPLİK YOLLARI ---
// Bu yollara sadece 'iplik_iscisi' ve 'admin' erişebilmeli
const iplikYetkisi = ['iplik_iscisi', 'admin'];

// Tüm iplikleri getir
app.get('/api/iplikler', [auth, authorize(iplikYetkisi)], async (req, res) => {
  try {
    const tumIplikler = await db.query("SELECT * FROM iplikler ORDER BY id DESC");
    res.json(tumIplikler.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Sunucu Hatası');
  }
});

// Yeni iplik ekle
app.post('/api/iplikler', [auth, authorize(iplikYetkisi)], async (req, res) => {
  try {
    const { iplik_tipi, stok_miktari_bobin } = req.body;
    const yeniIplik = await db.query(
      "INSERT INTO iplikler (iplik_tipi, stok_miktari_bobin) VALUES ($1, $2) RETURNING *",
      [iplik_tipi, stok_miktari_bobin]
    );
    res.status(201).json(yeniIplik.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Sunucu Hatası');
  }
});

// İplik güncelle
app.put('/api/iplikler/:id', [auth, authorize(iplikYetkisi)], async (req, res) => {
    try {
        const { id } = req.params;
        const { iplik_tipi, stok_miktari_bobin } = req.body;
        const guncelIplik = await db.query(
            "UPDATE iplikler SET iplik_tipi = $1, stok_miktari_bobin = $2, son_guncelleme = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *",
            [iplik_tipi, stok_miktari_bobin, id]
        );

        if (guncelIplik.rows.length === 0) {
            return res.status(404).json({ message: 'İplik bulunamadı.' });
        }
        res.json(guncelIplik.rows[0]);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Sunucu Hatası');
    }
});

// İplik sil
app.delete('/api/iplikler/:id', [auth, authorize(iplikYetkisi)], async (req, res) => {
    try {
        const { id } = req.params;
        const silmeSorgusu = await db.query("DELETE FROM iplikler WHERE id = $1 RETURNING *", [id]);

        if (silmeSorgusu.rows.length === 0) {
            return res.status(404).json({ message: 'İplik bulunamadı.' });
        }
        res.json({ message: 'İplik başarıyla silindi.' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Sunucu Hatası');
    }
});


app.listen(PORT, () => {
  console.log(`Sunucu ${PORT} portunda çalışıyor...`);
});