// 素材収集: プレイヤーのインベントリ(PlayerScript)を管理する役
//
// 旧: Pickaxe.js (つるはしで壁を掘る)
// 新: 素手で壁を「使う」と素材がもらえる方式に変更したため、
//     このアイテムは各プレイヤーに PlayerInventory.js を付与するだけの
//     管理アイテムとして使います。
//
// 【設定必須】
// ・このアイテムに PlayerScript コンポーネントを追加し、PlayerInventory.js を設定
// ・このアイテムに World Item Reference List を追加し、CraftManager を "craftManager" で登録
// ・このアイテムに Icon Asset List を追加し、3種類のアイコンを
//   "barrier1Icon" / "barrier2Icon" / "barrier3Icon" として登録
// ・このアイテムに Player Local Object Reference List を追加し、
//   inventoryText を登録
// ・GrabbableItem は不要です(外すか無効化してください)
//
// 旧 Turuhasi アイテムの設定をそのまま流用できます。

const REGISTER_INTERVAL = 1;   // プレイヤーを探す間隔(秒)
const REGISTER_RADIUS = 10000; // 実質ワールド全体をカバーする半径(m)

$.onStart(() => {
  $.state.registeredPlayerIds = $.state.registeredPlayerIds ?? [];
  $.state.timer = 0; // 最初のonUpdateですぐプレイヤーを探す
});

$.onUpdate((deltaTime) => {
  let timer = ($.state.timer ?? 0) - deltaTime;
  if (timer > 0) {
    $.state.timer = timer;
    return;
  }
  timer = REGISTER_INTERVAL;
  $.state.timer = timer;

  // 近く(実質全員)のプレイヤーに PlayerInventory.js を付与する
  const players = $.getPlayersNear($.getPosition(), REGISTER_RADIUS);
  const registered = $.state.registeredPlayerIds ?? [];
  let changed = false;

  for (const player of players) {
    if (registered.includes(player.id)) continue;

    try {
      // 同じプレイヤーに複数回呼ぶとインベントリがリセットされるため、
      // 必ず1回だけ呼ぶ(registeredPlayerIdsで管理)
      $.setPlayerScript(player);
      registered.push(player.id);
      changed = true;
      $.log(`InventoryManager: ${player.userDisplayName} にPlayerScriptを登録しました`);
    } catch (e) {
      $.log(`InventoryManager: PlayerScript登録失敗 -> ${e}`);
    }
  }

  if (changed) {
    $.state.registeredPlayerIds = registered;
  }
});
