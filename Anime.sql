CREATE TABLE anime (
   id integer primary key autoincrement,
   title text not null,
   [path] text not null unique,
   media text,
   fav int default 0,
   [count] default 0,
   info text,
   [date] date
);

CREATE TABLE history (
   id integer primary key autoincrement,
   [path] text not null unique,
   [count] integer default 0,
   last_date date
);