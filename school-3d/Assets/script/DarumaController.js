// だるまさんがころんだ風ゲーム - ClusterScript版
//
// 【設定必須】
// このアイテムに World Item Reference List を追加し、StartPointAudioアイテムを
// "startPointAudio" というIDで登録してください(見つかったときのSEをそちらで鳴らすため)。
//
// ゲーム開始は GameManager から "startGame" メッセージで通知されます。
// GameManager 側の World Item Reference List に、このアイテムを
// "daruma" というIDで登録してください。
// (ゲーム終了時は GameManager から "gameEnd" が届き、待機状態に戻ります)
//
// 【音声を追加する場合】
// このアイテムに Item Audio Set List を追加し、以下のIDで音声を登録してください。
// ・"darumaVoice"  : 背を向けている間に流す「だるまさんが転んだ」
// ・"darumaTurnSE" : 振り向く瞬間の効果音(任意)
// 登録したら、下の VOICE_ENABLED / TURN_SE_ENABLED を true にしてください。
// VOICE_DURATION は実際のクリップの長さに合わせてください。
// 音声は振り向くまでに必ず終わる必要があるため、
// VOICE_DURATION + VOICE_END_MARGIN が BACK_TIME_MAX(5秒)以下になるようにしてください。
// (目安: 音声は4.5秒以下)

const FOV_ANGLE = 60;         // 視野角(度)
const RAY_OFFSET = 0.3;       // 自己ヒットを避けるためのRayの前方オフセット
const SIGHT_RADIUS = 100;      // プレイヤーを検知する半径(m)
const WATCH_TIME = 2;         // 振り向いている時間(秒)
const BACK_TIME_MIN = 2;      // 背を向けている最小時間(秒)
const BACK_TIME_MAX = 5;      // 背を向けている最大時間(秒)
const INVINCIBLE_DURATION = 15; // 捕まった後、無敵になる時間(秒)

// ===== 音声の設定 =====
// 現状は音声アセットが無いため無効にしています。
// だるまアイテムの Item Audio Set List に音声を登録したら、
// 下の VOICE_ENABLED を true にしてください。
const VOICE_ENABLED = false;
const VOICE_AUDIO_ID = "darumaVoice"; // 背を向けている間に流す「だるまさんが転んだ」
const VOICE_DURATION = 4.0;           // VOICE_AUDIO_IDのクリップの長さ(秒)に合わせる
const VOICE_END_MARGIN = 0.5;         // 音声終了から振り向きまでの余裕(秒)

const TURN_SE_ENABLED = false;
const TURN_SE_AUDIO_ID = "darumaTurnSE"; // 振り向く瞬間の効果音(任意)

// 見つかったプレイヤーを戻す座標(ラウンドの開始地点)
// TODO: 実際の座標に書き換えてください(StartButton.jsのGAME_START_POSITIONと揃えるのがおすすめです)
const START_POSITION = new Vector3(-0.35, 0.5, -1.05);

// モデルの「顔・目」に相当するSubNodeの名前
const EYE_SUBNODE_NAME = "EyePoint";
const eyeNode = $.subNode(EYE_SUBNODE_NAME);

function angleBetweenDeg(a, b) {
  const na = a.clone().normalize();
  const nb = b.clone().normalize();
  const dot = Math.min(1, Math.max(-1, na.dot(nb)));
  return Math.acos(dot) * (180 / Math.PI);
}

function getEyeGlobalPose() {
  const pos = eyeNode.getGlobalPosition();
  const rot = eyeNode.getGlobalRotation();
  if (pos !== null && rot !== null) {
    return { position: pos, rotation: rot };
  }
  return { position: $.getPosition(), rotation: $.getRotation() };
}

function lookBack() {
  $.setRotation(Quaternion.euler(0, 90, 0), { warp: true });
}

function lookFront() {
  $.setRotation(Quaternion.euler(0, 270, 0), { warp: true });
}

// 背を向けている間の音声を再生する
function playBackVoice() {
  if (!VOICE_ENABLED) return;

  try {
    const voice = $.audio(VOICE_AUDIO_ID);
    voice.stop();
    voice.play();
  } catch (e) {
    $.log(`DarumaController: 音声の再生に失敗 -> ${e}`);
  }
}

// 背を向けている間の音声を停止する(ゲーム終了時など)
function stopBackVoice() {
  if (!VOICE_ENABLED) return;

  try {
    $.audio(VOICE_AUDIO_ID).stop();
  } catch (e) {
    $.log(`DarumaController: 音声の停止に失敗 -> ${e}`);
  }
}

// 振り向く瞬間の効果音を再生する
function playTurnSE() {
  if (!TURN_SE_ENABLED) return;

  try {
    $.audio(TURN_SE_AUDIO_ID).play();
  } catch (e) {
    $.log(`DarumaController: 振り向きSEの再生に失敗 -> ${e}`);
  }
}

// 背を向けている時間(2〜5秒)を返す
// 音声が振り向きまでに確実に終わるよう、音声の長さ+余裕より短くしない
function getBackDuration() {
  let min = BACK_TIME_MIN;

  if (VOICE_ENABLED) {
    min = Math.max(min, VOICE_DURATION + VOICE_END_MARGIN);
  }

  if (min > BACK_TIME_MAX) {
    // 音声が長すぎる場合の警告は onStart で1回だけ出す
    min = BACK_TIME_MAX;
  }

  return min + Math.random() * (BACK_TIME_MAX - min);
}

// 無敵タイマーを進める(経過時間分だけ減らし、切れたプレイヤーは削除する)
function updateInvincibility(deltaTime) {
  const invincible = $.state.invincible ?? {};
  let changed = false;

  for (const id in invincible) {
    const remaining = invincible[id] - deltaTime;
    if (remaining <= 0) {
      delete invincible[id];
    } else {
      invincible[id] = remaining;
    }
    changed = true;
  }

  if (changed) {
    $.state.invincible = invincible;
  }
}

function isInvincible(playerId) {
  const invincible = $.state.invincible ?? {};
  return (invincible[playerId] ?? 0) > 0;
}

function makeInvincible(playerId) {
  const invincible = $.state.invincible ?? {};
  invincible[playerId] = INVINCIBLE_DURATION;
  $.state.invincible = invincible;
}

function checkPlayersInSight() {
  const eye = getEyeGlobalPose();
  const origin = eye.position;
  const forward = new Vector3(-1, 0, 0).applyQuaternion(eye.rotation);//変更点

  const players = $.getPlayersNear(origin, SIGHT_RADIUS);

  for (const player of players) {
    if (isInvincible(player.id)) continue; // 無敵中のプレイヤーは判定しない

    const playerPos = player.getPosition();
    if (playerPos === null) continue;

    const toPlayer = playerPos.clone().sub(origin);
    const distance = toPlayer.length();
    if (distance < 0.01) continue;

    const angle = angleBetweenDeg(forward, toPlayer);
    if (angle >= FOV_ANGLE) continue;

    const rayOrigin = origin.clone().add(forward.clone().multiplyScalar(RAY_OFFSET));
    const direction = toPlayer.clone().normalize();
    const result = $.raycast(rayOrigin, direction, distance + 0.1);

    if (
      result !== null &&
      result.handle !== null &&
      result.handle.type === "player" &&
      result.handle.id === player.id
    ) {
      player.setPosition(START_POSITION);
      makeInvincible(player.id);

      try {
        const startPointAudio = $.worldItemReference("startPointAudio");
        startPointAudio.send("playCatchSE", null);
      } catch (e) {
        $.log(`DarumaController: startPointAudioの参照に失敗 -> ${e}`);
      }
    }
  }
}

// ゲーム開始: スタートボタン → GameManager → ここへ "startGame" が届く
function startGame() {
  $.state.phase = "Back";
  $.state.invincible = {};
  lookBack();

  // 音声とタイマーを同じタイミングで開始する
  // (音声は getBackDuration() の時間内に必ず終わる)
  playBackVoice();
  $.state.timer = getBackDuration();

  $.log(`DarumaController: ゲーム開始 (背を向ける時間: ${$.state.timer.toFixed(2)}秒)`);
}

// ゲーム終了: 音声を止めて待機状態に戻る
function endGame() {
  $.state.phase = "Idle";
  $.state.timer = 0;
  stopBackVoice();
  $.log("DarumaController: ゲーム終了");
}

$.onStart(() => {
  // スタートボタンが押されるまでは待機する
  $.state.phase = "Idle";
  $.state.timer = 0;
  $.state.invincible = {};
  lookBack();

  // 音声が2〜5秒の範囲に収まらない場合は警告する
  if (VOICE_ENABLED && VOICE_DURATION + VOICE_END_MARGIN > BACK_TIME_MAX) {
    $.log(
      `DarumaController: 音声が長すぎます(音声${VOICE_DURATION}秒 + 余裕${VOICE_END_MARGIN}秒 > 最大${BACK_TIME_MAX}秒)。` +
      `振り向く前に音声が終わらない可能性があります。`
    );
  }
});

$.onReceive((messageType, arg, sender) => {
  if (messageType === "startGame") {
    startGame();
  } else if (messageType === "gameEnd") {
    endGame();
  }
});

$.onUpdate((deltaTime) => {
  if ($.state.phase === "Idle") return;

  updateInvincibility(deltaTime);

  let timer = ($.state.timer ?? 0) - deltaTime;

  if ($.state.phase === "Back") {
    if (timer <= 0) {
      $.state.phase = "Watch";

      // 振り向く瞬間に音声が残らないよう、念のため明示的に停止する
      // (通常は getBackDuration() の時点で再生が終わっている)
      stopBackVoice();

      lookFront();
      playTurnSE();
      timer = WATCH_TIME;
    }
  } else if ($.state.phase === "Watch") {
    checkPlayersInSight();

    if (timer <= 0) {
      $.state.phase = "Back";
      lookBack();
      playBackVoice();
      timer = getBackDuration();
    }
  }

  $.state.timer = timer;
});
