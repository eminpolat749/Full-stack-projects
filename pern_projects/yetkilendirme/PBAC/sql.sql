create table roller (
	id serial primary key,
	rol_adi varchar(50) unique not null
);
insert into roller (rol_adi) values ('admin'), ('boya_iscisi'), ('iplik_iscisi');

create table izinler (
	id serial primary key,
	izin_kodu varchar(100) unique not null,
	aciklama text
);

insert into izinler (izin_kodu, aciklama) values 
	('CREATE_BOYALAR', 'Yeni boya ekleyebilir'),
	('READ_BOYALAR', 'Tüm boyaları listeleyebilir'),
	('UPDATE_BOYALAR', 'Boyaları güncelleyebilir'),
	('DELETE_BOYALAR', 'Boya silebilir'),
	('CREATE_IPLIKLER', 'Yeni iplik ekleyebilir'),
	('READ_IPLIKLER', 'Tüm iplikleri listeleyebilir'),
	('UPDATE_IPLIKLER', 'iplikleri güncelleyebilir'),
	('DELETE_IPLIKLER', 'iplik silebilir');
	

create table rol_izinleri (
	rol_id int not null references roller(id) on delete cascade,
	izin_id int not null references izinler(id) on delete cascade,
	primary key (rol_id, izin_id)
);

create table kullanicilar (
	id serial primary key,
	kullanici_adi varchar(100) unique not null,
	sifre varchar(255) not null,
	role_id int not null references roller(id)
);


create table boyalar (
	id serial primary key,
	boya_adi varchar(150) not null,
	stok_miktari_kg int not null default 0,
	son_guncelleme TIMESTAMP default CURRENT_TIMESTAMP
);

create table iplikler (
	id serial primary key,
	iplik_tipi varchar(150) not null,
	stok_miktari_bobin int not null default 0,
	son_guncelleme TIMESTAMP default CURRENT_TIMESTAMP
);

insert into rol_izinleri (rol_id, izin_id) 
	select r.id, i.id 
	from roller r, izinler i
	where r.rol_adi = 'boya_iscisi'
	and i.izin_kodu in ('CREATE_BOYALAR', 'READ_BOYALAR', 'UPDATE_BOYALAR', 'DELETE_BOYALAR');

insert into rol_izinleri (rol_id, izin_id)
	select r.id, i.id
	from roller r, izinler i
	where r.rol_adi = 'iplik_iscisi'
	and i.izin_kodu in ('CREATE_IPLIKLER', 'READ_IPLIKLER', 'UPDATE_IPLIKLER', 'DELETE_IPLIKLER');


insert into rol_izinleri (rol_id, izin_id)
	select r.id, i.id
	from roller r, izinler i
	where r.rol_adi = 'admin';



