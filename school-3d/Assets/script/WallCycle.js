// 素材収集: 対象オブジェクトの切り替え管理役
//
// 【設定必須】
// このアイテムに「World Item Reference List」コンポーネントを追加し、
// 対象にしたい壁を wall1 / wall2 / wall3 ... というIDで登録してください。
// 下のWALL_IDSに、登録したIDを全て書き並べてください(数はいくつでも構いません)。
//
// 【修正点】
// ItemScriptはコールバック呼び出しをまたいでグローバル変数を保持できる保証がなく、
// onStartもアイテム生成時にしか呼ばれません。
// そのため候補リストをグローバル変数に保持すると、時間経過後に候補が消えて
// 壁が一切アクティブにならなくなることがあります。
// ここでは毎回WALL_IDSから参照を作り直し、アクティブな壁のIDを$.stateに保存します。

const CYCLE_INTERVAL = 5;      // 対象オブジェクトを切り替える間隔(秒)
const ACTIVE_COUNT = 4;        // 同時に点滅させる数
const WALL_IDS = ["wall1", "wall2", "wall3", "wall4", "wall5", "wall6"];

// World Item Reference Listから壁を引き直す(状態をグローバル変数に持たない)
function resolveWalls() {
  const walls = [];
  for (const id of WALL_IDS) {
    try {
      walls.push({ id, item: $.worldItemReference(id) });
    } catch (e) {
      $.log(`WallCycle: ID "${id}" の参照に失敗 -> ${e}`);
    }
  }
  return walls;
}

$.onStart(() => {
  $.log("WallCycle: onStart開始");

  $.state.activeWallIds = $.state.activeWallIds ?? []; // アクティブな壁はIDで保存する
  $.state.timer = CYCLE_INTERVAL;
  pickNextWalls();
});

$.onUpdate((deltaTime) => {
  let timer = ($.state.timer ?? CYCLE_INTERVAL) - deltaTime;
  if (timer <= 0) {
    pickNextWalls();
    timer = CYCLE_INTERVAL;
  }
  $.state.timer = timer;
});

function pickNextWalls() {
  try {
    // 前回アクティブだった壁をIDから引き直して非アクティブに戻す
    const previousIds = $.state.activeWallIds ?? [];
    for (const id of previousIds) {
      try {
        $.worldItemReference(id).send("deactivate", null);
      } catch (e) {
        $.log(`WallCycle: 前回の壁 "${id}" の参照に失敗 -> ${e}`);
      }
    }

    // 候補は毎回作り直す(メモリが消えても復旧できる)
    const candidates = resolveWalls();
    $.log(`WallCycle: 見つかった対象候補の数 = ${candidates.length}`);
    if (candidates.length === 0) return;

    // candidatesの中からACTIVE_COUNT個を重複なしでランダムに選ぶ
    const shuffled = [...candidates].sort(() => Math.random() - 0.5);
    const count = Math.min(ACTIVE_COUNT, shuffled.length);
    const picked = shuffled.slice(0, count);

    for (const wall of picked) {
      $.log(`WallCycle: 壁 "${wall.id}" にactivateを送信しました`);
      wall.item.send("activate", null);
    }

    // 次回deactivateするためにIDを保存する
    $.state.activeWallIds = picked.map((wall) => wall.id);
  } catch (e) {
    $.log(`WallCycle: pickNextWallsでエラー -> ${e}`);
  }
}
