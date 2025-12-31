/* videos.db Anime テーブル) の操作を行うクラス */
import Database from 'better-sqlite3'
import fs from 'fs'
import path from 'path'

export default class Anime {
  // コンストラクタ
  constructor(dbpath) {
    this.db = new Database(dbpath)
  }

  // SQL クエリを実行する
  async query(sql, params = []) {
    return this.db.prepare(sql).all(params)
  }

  // 動画フォルダを追加する
  insert(item) {
    const sql = `INSERT INTO anime (title, path, media, fav, info, date) VALUES (?, ?, ?, ?, ?, date())`
    const stmt = this.db.prepare(sql)
    const result = stmt.run(item.title, item.path, item.media, item.fav, item.info)
    return result.lastInsertRowid
  }

  // 動画フォルダを更新する
  update(item) {
    const sql = `UPDATE anime SET title = ?, path = ?, media = ?, fav = ?, info = ? WHERE id = ?`
    const stmt = this.db.prepare(sql)
    const result = stmt.run(item.title, item.path, item.media, item.fav, item.info, item.id)
    return result.changes
  }

  // fav < 0 である動画フォルダを削除する
  deleteFavMinus() {
    const sql = `DELETE FROM anime WHERE fav < 0`
    const stmt = this.db.prepare(sql)
    const result = stmt.run()
    return result.changes
  }

  // 動画フォルダ情報を id で取得する
  getById(id) {
    const sql = `SELECT * FROM anime WHERE id = ?`
    const stmt = this.db.prepare(sql)
    return stmt.get(id)
  }

  // 動画フォルダのパス名から id を取得する
  getIdByPath(path) {
    const sql = `SELECT id FROM anime WHERE path = ?`
    const stmt = this.db.prepare(sql)
    const row = stmt.get(path)
    return row ? row.id : null
  }

  // 条件に従って動画フォルダ情報を取得する
  getAll(filter = '', order = 'ASC') {
    let sql = `SELECT * FROM anime`
    if (filter.length > 0) {
      sql += ` WHERE instr(LOWER(title), ?) > 0 OR instr(LOWER(info), ?) > 0 OR instr(path, ?) > 0`
    }
    sql += ` ORDER BY id ${order}`
    const params = filter.length > 0 ? [filter, filter, filter] : []  
    const stmt = this.db.prepare(sql)
    return stmt.all(params)
  }

  // お気に入りの動画フォルダを取得する
  getFavorites() {
    const sql = `SELECT * FROM anime WHERE fav > 0 ORDER BY fav DESC, title ASC`
    const stmt = this.db.prepare(sql)
    return stmt.all()
  }

  // count をインクリメントする
  incrementCount(id) {
    const sql = `UPDATE anime SET count = count + 1 WHERE id = ?`
    const stmt = this.db.prepare(sql)
    const result = stmt.run(id)
    return result.changes
  }

  // 指定したフォルダ内の動画ファイル一覧を取得する
  async getFolderContents(folder) {
    const exts = ['.mp4', '.webm', '.ogg', '.mkv', '.mov', '.avi', '.wmv', '.mpg']
    //const exts = ['.mp4', '.webm', '.ogg']
    try {
      const files = await fs.promises.readdir(folder)
      const files2 = files.filter(file => exts.includes(path.extname(file).toLowerCase()))
      let fullPaths = files2.map(file => path.join(folder, file))
      return fullPaths
    }
    catch (err) {
      console.error('フォルダ読み込みエラー:', err)
      return []
    }
  }

  // 動画視聴履歴に項目を追加する
  async addHistory(file) {
    // すでに履歴にこのファイルが存在するか？
    const sqlCheck = `SELECT id FROM history WHERE path = ?`
    const stmtCheck = this.db.prepare(sqlCheck)
    const row = stmtCheck.get(file)
    // 存在しない場合は追加する
    if (!row) {
      const sql = `INSERT INTO history (path, count, last_date) VALUES (?, 1, date())`
      const stmt = this.db.prepare(sql)
      stmt.run(file)
    }
    else {
      // 既に存在する場合は count をインクリメントし、date を更新したデータを挿入する。
      // const sql = `UPDATE history SET count = count + 1, last_date = date() WHERE path = ?`
      let stmt = this.db.prepare('SELECT MAX(count) AS maxcount FROM history WHERE path = ?')
      let rows = stmt.all(file)
      let count = rows[0].maxcount + 1
      const sql = `INSERT INTO history (path, count, last_date) VALUES (?, ?, date())`
      stmt = this.db.prepare(sql)
      stmt.run(file, count)
    }
  }

  // 視聴履歴を取得する
  async getHistory(order, filter='') {
    let sql = 'SELECT id, [path], [count], last_date FROM history'
    if (filter != '') {
      sql += ` WHERE instr(path, '${filter}')`
    }
    sql +=  ` ORDER BY id ${order}`
    const stmt = this.db.prepare(sql)
    return stmt.all()
  }

  // 古い履歴を指定行数だけ削除する。
  removeHistory(n) {
    const sql = 
`DELETE FROM history
WHERE id IN (
    SELECT id
    FROM history
    ORDER BY id ASC
    LIMIT ?
)`
    const stmt = this.db.prepare(sql)
    stmt.run(n)
  }

}