/* koa2_server */
/* ESM (ECMAScript Modules) 形式でのインポートを使用 */
import Koa from 'koa';
import Router from '@koa/router';
import bodyParser from 'koa-bodyparser';
import views from 'koa-views';
import path from 'path';
import fs from 'fs'
import { fileURLToPath } from 'url'
import KoaLogger from 'koa-logger'
import serve from 'koa-static'
import anime from './Anime.js'
import { createRequire } from 'module';
import { spawn } from 'child_process'

// __dirname を取得するヘルパー関数 (CJS では自動的に提供されるが、ESM では提供されないため)
function getAppDir() {
  // 現在のモジュールのURL (例: file:///path/to/my-module.mjs)
  const moduleUrl = import.meta.url;
  // URLをファイルパスに変換
  const __filename = fileURLToPath(moduleUrl)
  // ファイルパスからディレクトリパスを取得
  const __dirname = path.dirname(__filename)
  return __dirname
}

// package.json の内容を取得
function getPackageInfo(key) {
  const require = createRequire(import.meta.url);
  const pkg = require('./package.json');
  return pkg[key] || ''
}

// Koa アプリケーションの初期化
const app = new Koa()
// ルーターの初期化
const router = new Router()
// Anime クラスのインスタンス化 (データベースパスを指定)
const animeDb = new anime('videos.db')
// ミドルウェアの設定
app.use(KoaLogger())
app.use(bodyParser())
// テンプレートエンジンの設定
const __dirname = getAppDir()
app.use(views(__dirname + '/views', { extension: 'pug' }));
app.use(views(path.join(__dirname, '/views'), {
  map: { pug: 'pug' }
}))

// ルート '/' ハンドラの定義
router.get('/', async (ctx) => {
  let message = ''
  const order = ctx.query.order || 'ASC'
  const filter = ctx.query.filter || ''
  if (filter.length > 0) {
    message = `検索結果: "${filter}"`
  }
  message += ` 並び順: ${order == 'ASC' ? '昇順' : '降順'}`
  const items = animeDb.getAll(filter, order)
  if (items.length == 0) {
    message = 'データがありません。'
  }
  // Pug テンプレートをレンダリングしてレスポンスを返す
  const version = getPackageInfo('version')
  const description = getPackageInfo('description')
  const title = `${description} (ver.${version})`
  await ctx.render('index', {'title': title, 'items':items, 'message':message});
})

// 項目の追加
router.get('/additem', async (ctx) => {
  await ctx.render('additem', {'message':'', 'title': '', 'path':'', 'media':'', 'fav':0, 'info':''})
})
router.post('/additem', async (ctx) => {
  const data = ctx.request.body
  if (fs.existsSync(data.path) == false) {
    await ctx.render('error', {'message':'指定されたパスが存在しません。', hreftype:'back'})
    return
  }
  const id2 = animeDb.getIdByPath(data.path.replaceAll('\\', '/'))
  if (id2 != null) {
    await ctx.render('error', {'message':'指定されたパスは既に登録されています。', hreftype:'back'})
    return
  }
  let path2 = data.path.replaceAll('\\', '/')
  if (path2.endsWith('/')) {
    // パス名の最後が '/' なら、それを削除する。
    path2 = path2.slice(0, -1)
  }
  if (data.title.trim() == '') {
    await ctx.render('error', {'message':'タイトルが空欄です。', hreftype:'back'})
    return
  }
  const item = {
    title: data.title.trim(),
    path: path2,
    media: data.media.trim(),
    fav: parseInt(data.fav),
    info: data.info.trim()
  }
  const id = animeDb.insert(item)
  await ctx.render('additem', {'title': data.title, 'path':path2, 'media':data.media, 'fav':data.fav, 'info':data.info, 'message':`ID=${id} の項目を追加しました。`})
})

// 項目の更新
router.get('/updateitem/:id', async (ctx) => {
  const id = ctx.params.id
  const item = animeDb.getById(id)
  if (item) {
    await ctx.render('updateitem', {'message':'', 'id':item.id, 'title': item.title, 'path':item.path, 'media':item.media, 'fav':item.fav, 'info':item.info})
  } else {
    await ctx.render('updateitem', {'message':`ID=${id} の項目は存在しません。`, 'id':'', 'title': '', 'path':'', 'media':'', 'fav':0, 'info':''})
  }
})
router.post('/updateitem', async (ctx) => {
  const data = ctx.request.body
  if (fs.existsSync(data.path) == false) {
    await ctx.render('error', {'message':'指定されたパスが存在しません。', 'hreftype':'back'})
    return
  }
  let path2 = data.path.replaceAll('\\', '/')
  if (path2.endsWith('/')) {
    // パス名の最後が '/' なら、それを削除する。
    path2 = path2.slice(0, -1)
  }
  const item = {
    id: parseInt(data.id),
    title: data.title,
    path: path2,
    media: data.media,
    fav: parseInt(data.fav),
    info: data.info
  }
  const changes = animeDb.update(item)
  await ctx.render('updateitem', {'id': item.id, 'title': data.title, 'path': path2, 'media':data.media, 'fav':data.fav, 'info':data.info, 'message':`ID=${item.id} の項目を更新しました。(${changes} 件変更)`})
})

// fav > 0 の項目を降順で表示する。
router.get('/favorites', async (ctx) => {
  let message = 'お気に入り'
  const items = animeDb.getFavorites()
  if (items.length == 0) {
    message = 'お気に入り登録されたデータがありません。'
  }
  const version = getPackageInfo('version')
  const description = getPackageInfo('description')
  const title = `${description} - お気に入り (ver.${version})`
  await ctx.render('index', {'title': title, 'items':items, 'message':message})
})

// フォルダ内の動画ファイル一覧
router.get('/folder_contents/:id', async (ctx) => {
  let files = []
  let message = ''
  const id = ctx.params.id
  const item = animeDb.getById(id)
  if (item) {
    const folderPath = item.path
    try {
      files = await animeDb.getFolderContents(folderPath)
      if (files.length == 0) {
        message = 'フォルダ内に動画ファイルが見つかりません。'
      }
      else {
        message = `フォルダ内に ${files.length} 個の動画ファイルが見つかりました。`
      }
    }
    catch (err) {
      message = `フォルダを開けません。(${err.message})`
    }
    await ctx.render('folder_contents', {'title': item.title, 'files': files, 'message': message})
  }
  else {
    await ctx.render('folder_contents', {'title': '', 'files': [], 'message':`ID=${id} の項目は存在しません。`})
  }
})

// 動画を表示する。
router.get('/play', async (ctx) => {
  const path1 = ctx.query.path || ''
  const path2 = path1.replaceAll('\\', '/')
  const title = path.basename(path1)
  // mp4 かそれ以外の動画か判別する。
  const ext = path.extname(path1).toLowerCase()
  const host = ctx.request.header.host || ''
  if (process.platform == 'win32' && (host == 'localhost:3130' || host == '127.0.0.1:3130') && (ext === '.avi' || ext === '.mkv' || ext === '.wmv' || ext === '.mov' || ext === '.flv' || ext === '.mpg' || ext === '.mpeg')) {
    // Windows でホストが localhost の場合は、外部メディアプレーヤーで再生する。
    // ただし、mp4, webm, ogg 形式はブラウザで再生できるので除外する。
    // 外部メディアプレーヤーは、環境変数 'mediaplayer' で指定されたものを使う。
    const player = getPackageInfo('mediaplayer') || 'C:\\Program Files (x86)\\Windows Media Player\\wmplayer.exe'
    spawn(player, [path1], { detached: true, stdio: 'ignore' }).unref()
    // path1 の視聴カウントを増やす。
    const folder = path.dirname(path2)
    const id2 = animeDb.getIdByPath(folder)
    if (id2 != null)  
      animeDb.incrementCount(id2)
    // 警告ページを表示する。
    await ctx.render('warning', {'message':'この動画はブラウザで再生できません。代わりに外部メディアプレーヤーで動画を再生しました。', 'hreftype':'close'})
  }
  else if (ext !== '.mp4' && ext !== '.webm' && ext !== '.ogg') {
    await ctx.render('warning', {'message':'ブラウザ表示に対応していない動画形式です。メディアプレーヤーなどで表示してください。', 'hreftype':'close'})
  }
  else {
    // path1 の視聴カウントを増やす。
    const folder = path.dirname(path2)
    const id2 = animeDb.getIdByPath(folder)
    if (id2 != null)  
      animeDb.incrementCount(id2)
    // 履歴にこの動画を追加する
    await animeDb.addHistory(path1)
    // 動画を表示する。
    await ctx.render('show_video', {'title': title, 'path': path1})
  }
})

// 動画ファイルをクライアントへ送信する。
router.get('/send_video', async (ctx) => {
  const file = ctx.query.path || ''
  if (file) {
    try {
      ctx.set('Content-Type', 'application/octet-stream')
      ctx.body = fs.createReadStream(file)
    }
    catch (err) {
      ctx.status = 404
      ctx.body = `ファイルが見つかりません。(${err.message})`
    }
  }
  else {
    ctx.status = 400
    ctx.body = 'ファイルパスが指定されていません。'
  }
})

// 視聴履歴を表示する。
router.get('/history', async (ctx) => {
  let message = ''
  const filter = ctx.query.filter || ''
  const order = ctx.query.order || 'ASC'
  const items = await animeDb.getHistory(order, filter)
  if (items.length == 0) {
    message = '視聴履歴がありません。'
  }
  else if (filter != '') {
    message = 'フィルター: ' + filter
  }
  const title = "視聴履歴"
  await ctx.render('history', {'title': title, 'history':items, 'message':message})
})

// 古い履歴を削除する。
router.get('/remove_history', async ctx => {
  const n = ctx.query.lines
  try {
    animeDb.removeHistory(n)
    ctx.type = "text/plain"
    ctx.body = "OK: 画面をリロードしてください。"
  }
  catch (err) {
    ctx.type = "text/plain"
    ctx.body = "Error: " + err.message
  }
})


// エラーを表示する。
router.get('/error', async (ctx) => {
  const message = ctx.query.message || '不明なエラーです。'
  const hreftype = ctx.query.hreftype || 'back'  // back, home, close
  await ctx.render('error', {'message': message, 'hreftype':hreftype})
})


// アプリケーションにルートを適用する。
app.use(router.routes()).use(router.allowedMethods());

// 'public'ディレクトリ内のファイルを静的ファイルとして公開
app.use(serve(path.join(path.dirname("."), 'public')))

// サーバの開始
const PORT = process.env.PORT || 3130;
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
})