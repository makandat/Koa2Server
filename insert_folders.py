#!/usr/bin/env python3
#  insert_folders.py : 指定した親フォルダの子フォルダを videos.db anime テーブルに登録する。
#    Version 1.1.0
import os, sys, re
import sqlite3

DBPATH = "./videos.db"

# 子フォルダを videos.db の anime テーブルに登録する。
def insert_item(cur, folder):
  # path
  folder2 = folder.replace('\\', '/')
  # title
  title = folder2.split('/')[-1].replace("'", "''")
  # 登録する。
  folder3 = folder2.replace("'", "''")
  sql = f"INSERT INTO anime(title, path, media, info, date) VALUES('{title}', '{folder2}', '', '', date())"
  cur.execute(sql)
  print(sql)
  return
  
# フォルダ内の項目に動画ファイルがあるかチェックする。
def exists_video_files(items):
  PATTERN = r".*\.(mp4|avi|mov|wmv|mpg)$"
  for f in items:
    if re.match(PATTERN, f, re.IGNORECASE):
      return True
  return False

# 親フォルダを取得
folder = ""
if len(sys.argv) <= 1:
  folder = input("親フォルダを指定してください。")
else:
  folder = sys.argv[1]

# データベースを初期化
conn = sqlite3.connect(DBPATH)
cur = conn.cursor()

# パスのセパレータを決める。
sep = "/"
if os.name == 'nt':
  sep = "\\"

# フォルダ内の項目を取得する。
items = os.listdir(folder)

# サブフォルダが存在するかチェック
for item in items:
  # 子フォルダがない場合は、その親フォルダに動画ファイルが含まれているか？
  if os.path.isdir(item) == False and exists_video_files(items):
    # そのフォルダに動画ファイルが存在する場合、そのフォルダを登録する。
    print(folder)
    try:
      insert_item(cur, folder)
    except:
      print(f"Error: '{folder}' の登録に失敗しました。(ヒント)すでに登録されたフォルダは登録できません。")
    break
  else:
    # フォルダの子要素を取得
    for item in items:
      subfolder = folder + sep + item
      # その子要素がディレクトリでないなら、次の要素へ。
      if os.path.isdir(subfolder) == False:
        continue
      print(subfolder)
      # sqlite3 videos.db に登録する。
      try:
        insert_item(cur, subfolder)
      except:
        print(f"Error: '{subfolder}' の登録に失敗しました。(ヒント)すでに登録されたサブフォルダは登録できません。")
conn.commit()
conn.close()
print("完了。")
