-- Rolleri tanımlamak için özel bir tip (ENUM) oluşturuyoruz.
-- Bu, 'rol' sütununa sadece bu üç değerden birinin girilebilmesini sağlar.
CREATE TYPE rol_tipi AS ENUM ('admin', 'boya_iscisi', 'iplik_iscisi');

-- 1. Kullanıcılar Tablosu (Authentication ve Authorization için)
CREATE TABLE kullanicilar (
    id SERIAL PRIMARY KEY,
    kullanici_adi VARCHAR(100) UNIQUE NOT NULL,
    sifre VARCHAR(255) NOT NULL, -- Buraya 'bcrypt' ile hash'lenmiş şifreyi kaydedeceğiz.
    rol rol_tipi NOT NULL
);

-- 2. Boyalar Tablosu
CREATE TABLE boyalar (
    id SERIAL PRIMARY KEY,
    boya_adi VARCHAR(150) NOT NULL,
    stok_miktari_kg INT NOT NULL DEFAULT 0,
    son_guncelleme TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. İplikler Tablosu
CREATE TABLE iplikler (
    id SERIAL PRIMARY KEY,
    iplik_tipi VARCHAR(150) NOT NULL,
    stok_miktari_bobin INT NOT NULL DEFAULT 0,
    son_guncelleme TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);