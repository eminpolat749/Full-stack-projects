const express = require('express');
const cors = require('cors');
const db = require('./db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.post('/auth/register', async (req, res) => {
    try {
        const { kullanici_adi, sifre, rol_adi } = req.body;

        const rolSorgu = await db.query("SELECT id FROM roller WHERE rol_adi = $1", [rol_adi]);
        if (rolSorgu.rows.length === 0) {
            return res.status(400).json({ message: 'Geçersiz rol tipi.' });
        }
        const role_id = rolSorgu.rows[0].id;

        const salt = await bcrypt.genSalt(10);
        const sifreHash = await bcrypt.hash(sifre, salt);

        const yeniKullanici = await db.query("INSERT INTO kullanicilar (kullanici_adi, sifre, role_id) VALUES ($1, $2, $3) RETURNING id, kullanici_adi", [kullanici_adi, sifreHash, role_id]);

        const responseData = {
            ...yeniKullanici.rows[0],
            rol: rol_adi
        };

        res.status(201).json(responseData);

    } catch (err) {
        console.error(err.message);
        if (err.code === '23505') {
            return res.status(400).json({ message: 'Bu kullanici adi zaten alinmis.' });
        }
        res.status(500).send('Sunucu hatasi');
    }
});

app.post('/auth/login', async (req, res) => {
    try {
        const { kullanici_adi, sifre } = req.body;
        const kullaniciSorgu = await db.query(`
            SELECT k.*, r.rol_adi
            FROM kullanicilar k
            JOIN roller r ON k.role_id = r.id
            WHERE k.kullanici_adi = $1`, [kullanici_adi]);

        if (kullaniciSorgu.rows.length === 0) {
            return res.status(401).json({ message: 'Geçersiz kullanici adi veya sifre.' });
        }

        const kullanici = kullaniciSorgu.rows[0];

        const sifreDogruMu = await bcrypt.compare(sifre, kullanici.sifre);
        if (!sifreDogruMu) {
            return res.status(401).json({ message: 'Geçersiz kullanici adi veya sifre. '});
        }

        const izinSorgusu = await db.query(`
            SELECT i.izin_kodu
            FROM izinler i
            JOIN rol_izinleri ri ON i.id = ri.izin_id
            WHERE ri.rol_id = $1`, [kullanici.role_id]
        );

        const izinler = izinSorgusu.rows.map(row => row.izin_kodu);

        const payload = {
            kullanici: {
                id: kullanici.id,
                rol: kullanici.rol_adi,
                izinler: izinler
            }
        };

        const token = jwt.sign(
            payload,
            process.env.JWT_SECRET,
            { expiresIn: '1h' }
        );

        res.json({ token });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Sunucu hatasi');
    }
});

const auth = (req, res, next) => {
    const token = req.header('x-auth-token');
    if (!token) {
        return res.status(401).json({ message: 'Token yok. Yetkilendirme reddedildi.' });
    }
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.kullanici = decoded.kullanici;
        next();
    } catch (err) {
        res.status(401).json({ message: 'Token geçerli değil.' });
    }
};

const authorize = (gerekliIzinler) => {
    return (req, res, next) => {
        const kullaniciIzinleri = req.kullanici.izinler;

        if (!kullaniciIzinleri || kullaniciIzinleri.length === 0) {
            return res.status(403).json({ message: 'Kullanicinin hicbir yetkisi yok.' });
        }

        const hasAllPermissions = gerekliIzinler.every(izin => kullaniciIzinleri.includes(izin));

        if (!hasAllPermissions) {
            return res.status(403).json({ message: 'Bu işlemi yapmaya yetkiniz yok.' });
        }

        next();
    };
};

app.get('/api/boyalar', [auth, authorize(['READ_BOYALAR'])], async (req, res) => {
    try {
        const tumBoyalar = await db.query("SELECT * FROM boyalar ORDER BY id DESC");
        res.json(tumBoyalar.rows);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Sunucu hatasi');
    }
});

app.post('/api/boyalar', [auth, authorize(['CREATE_BOYALAR'])], async (req, res) => {
    try {
        const { boya_adi, stok_miktari_kg } = req.body;
        const yeniBoya = await db.query("INSERT INTO boyalar (boya_adi, stok_miktari_kg) VALUES ($1, $2) RETURNING *", 
            [boya_adi, stok_miktari_kg]
        );
        res.status(201).json(yeniBoya.rows[0]);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Sunucu hatasi.');
    }
});

app.put('/api/boyalar/:id', [auth, authorize(['UPDATE_BOYALAR'])], async (req, res) => {
    try {
        const { id } = req.params;
        const { boya_adi, stok_miktari_kg } = req.body;
        const guncelBoya = await db.query("UPDATE boyalar SET boya_adi = $1, stok_miktari_kg = $2, son_guncelleme = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *", 
            [boya_adi, stok_miktari_kg, id]
        );
        if (guncelBoya.rows[0].length === 0) {
            return res.status(404).json({ message: 'Boya bulunamadi.' });
        }
        res.json(guncelBoya.rows[0]);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Sunucu hatasi.');
    }
});

app.delete('/api/boyalar/:id', [auth, authorize(['DELETE_BOYALAR'])], async (req, res) => {
    try {
        const { id } = req.params;
        const silmeSorgusu = await db.query("DELETE FROM boyalar where id = $1 RETURNING *", [id]);
        if (silmeSorgusu.rows.length === 0) {
            return res.status(404).json({ message: 'Boya bulunamadi' });
        }
        res.json({ message: 'Boya basariyla silindi.' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Sunucu hatasi');
    }
});

app.get('/api/iplikler', [auth, authorize(['READ_IPLIKLER'])], async (req, res) => {
    try {
        const tumIplikler = await db.query("SELECT * FROM iplikler ORDER BY id DESC");
        res.json(tumIplikler.rows);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Sunucu hatasi');
    }
});

app.post('/api/iplikler', [auth, authorize(['CREATE_IPLIKLER'])], async (req, res) => {
    try {
        const { iplik_tipi, stok_miktari_bobin } = req.body;
        const yeniIplik = await db.query("INSERT INTO iplikler (iplik_tipi, stok_miktari_bobin) VALUES ($1, $2) RETURNING *",
            [iplik_tipi, stok_miktari_bobin]
        );
        res.status(201).json(yeniIplik.rows[0]);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Sunucu hatasi');
    }
});

app.put('/api/iplikler/:id', [auth, authorize(['UPDATE_IPLIKLER'])], async (req, res) => {
    try {
        const { id } = req.params;
        const { iplik_tipi, stok_miktari_bobin } = req.body;
        const guncelIplik = await db.query("UPDATE iplikler SET iplik_tipi = $1, stok_miktari_bobin = $2, son_guncelleme = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *",
            [iplik_tipi, stok_miktari_bobin, id]
        );
        if (guncelIplik.rows.length === 0) {
            return res.status(404).json({ message: 'Iplik bulunamadi' });
        }
        res.json(guncelIplik.rows[0]);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Sunucu hatasi');
    }
});

app.delete('/api/iplikler/:id', [auth, authorize(['DELETE_IPLIKLER'])], async (req, res) => {
    try {
        const { id } = req.params;
        const silmeSorgusu = await db.query("DELETE FROM iplikler WHERE id = $1 RETURNING *", [id]);
        if (silmeSorgusu.rows.length === 0) {
            return res.status(404).json({ message: 'Iplik bulunamadi' });
        }
        res.json({ message: 'Iplik basariyla silindi' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Sunucu hatasi');
    }
});

app.listen(PORT, () => {
    console.log(`Sunucu ${PORT} portunda calisiyor...`);
});



