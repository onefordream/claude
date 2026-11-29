/* 端末内コーチ（ルールベース）— AIを使わなくても「何を・どう変えれば・どうなるか・どれだけ練習するか」を出す
 * AIコーチ（Claude）を使う場合も、この結果を下書きとして渡して深掘りしてもらう。
 */

/* ---------------- 練習ドリル集 ---------------- */
export const DRILLS = {
  metronome: { name: 'メトロノーム素振り', where: '自宅', tools: 'メトロノームアプリ', how: '「イチ・ニ・サン」でトップ、「シ」でインパクト。テンポ 72〜80bpm で 3拍子→1拍子のリズムを体に入れる。', reps: '20回 × 2セット', minutes: 10 },
  pauseTop: { name: 'トップで1秒止める素振り／ハーフショット', where: '練習場・自宅', tools: '7番アイアン', how: 'トップで1秒止めてから、下半身から切り返して振り下ろす。急いで打ちにいく癖を抜く。', reps: '15球 × 2セット', minutes: 15 },
  wallButt: { name: 'お尻を壁につけたまま振る（前傾キープ）', where: '自宅', tools: '壁・クラブ', how: '壁から靴1足分離れてアドレスし、お尻を壁に軽く当てる。バックスイング〜フォローまでお尻が壁から離れないように振る。', reps: 'ゆっくり 15回 × 2セット', minutes: 10 },
  chairDrill: { name: '椅子ドリル（腰の突っ込み防止）', where: '自宅・練習場', tools: '椅子（またはゴルフバッグ）', how: 'お尻の後ろに椅子の背を置き、インパクトでもお尻が背に触れたままにする。', reps: 'ハーフスイング 20回', minutes: 10 },
  headWall: { name: '頭を壁に当てた回転ドリル（軸の安定）', where: '自宅', tools: '壁・クッション', how: '前傾した頭をクッション越しに壁へ軽く当て、腕を組んで肩を回す。頭が壁から離れない・押し付けない範囲で回る。', reps: '左右 20回 × 2セット', minutes: 8 },
  stickSway: { name: 'スティックで右腰の壁を作る', where: '練習場', tools: 'アライメントスティック', how: '右腰の外側にスティック（傘）を立て、バックスイングで腰が触れないように回転する。', reps: '20球', minutes: 15 },
  crossArm: { name: 'クロスアーム回転（捻転差づくり）', where: '自宅', tools: 'クラブ1本', how: 'クラブを胸の前で抱え、腰の向きは 45° で止めて肩だけ 90° 回す。下半身を我慢して捻じれを作る。', reps: '左右 15回 × 3セット', minutes: 8 },
  stepDrill: { name: 'ステップ打ち（体重移動）', where: '練習場', tools: '7番アイアン', how: '両足をそろえて構え、テークバックで左足を一歩踏み出し、着地と同時に切り返して打つ。', reps: '20球 × 2セット', minutes: 15 },
  finishHold: { name: 'フィニッシュ3秒キープ', where: '練習場', tools: '全クラブ', how: '打った後、左足一本で3秒立つ。右足はつま先立ちで靴底が後ろを向くまで振り切る。', reps: '全球', minutes: 0 },
  gateDrill: { name: 'ヘッドカバーでゲートを作る（軌道修正）', where: '練習場', tools: 'ヘッドカバー2個', how: 'ボールの外側やや手前と内側やや先にヘッドカバーを置き、触れずに内側から抜く。アウトサイドイン矯正。', reps: '30球', minutes: 20 },
  rightElbow: { name: '右脇にタオルを挟んで振る', where: '練習場・自宅', tools: 'タオル', how: '右脇のタオルを落とさずにハーフスイング。切り返しで右肘が体の前に下りてくる感覚を作る。', reps: '20球', minutes: 10 },
  pumpDrill: { name: 'パンプドリル（下ろす順番）', where: '練習場', tools: '7番アイアン', how: 'トップから腰の高さまで2回下ろして戻し、3回目でそのまま打つ。腰から先に動く順番を覚える。', reps: '15球 × 2セット', minutes: 15 },
  lagDrill: { name: 'タメを作るL字ドリル', where: '練習場', tools: '7番アイアン', how: '腰〜腰の振り幅で、ダウンで左腕とシャフトのL字を保ったまま腰の高さまで下ろし、そこから一気に振り抜く。', reps: '20球', minutes: 15 },
  faceSquare: { name: 'ハーフスイングでフェース管理', where: '練習場', tools: '7番アイアン', how: '腰〜腰の振り幅で、フォローでフェースが正面（背骨と同じ角度）を向くように。真っすぐ飛ぶ確率を上げる。', reps: '30球', minutes: 15 },
  gripCheck: { name: 'グリップの見直し', where: '自宅', tools: '鏡', how: '左手のナックルが2〜3個見える握り（スライスなら強め、フックなら弱めに）。毎回同じ形で握れるか鏡でチェック。', reps: '握り直し 20回', minutes: 5 },
  teeHeight: { name: 'ティーの高さ・ボール位置の調整', where: '練習場', tools: 'ティー', how: 'ドライバーはボール半分がヘッドより上、ボール位置は左かかと線上。打ち出しの高さを3段階打ち分ける。', reps: '20球', minutes: 15 },
  impactBag: { name: 'ハンドファーストのインパクト確認', where: '自宅・練習場', tools: 'インパクトバッグ／クッション', how: 'インパクトの形（手が左太もも前・左手首がまっすぐ）で止める。すくい打ちを直して打ち出しを適正に。', reps: '20回', minutes: 8 },
  speedTrain: { name: '軽い棒→重い棒の連続素振り（スピード強化）', where: '自宅', tools: 'アライメントスティック・クラブ', how: '軽いものを全力で5回、通常クラブで5回、左打ちで5回。週3回で4〜8週間続けるとヘッドスピードが上がる。', reps: '3セット', minutes: 10 },
  coinMeet: { name: 'コイン打ち（芯で当てる）', where: '練習場', tools: 'コイン／マーカー', how: 'ボールの先に置いたマーカーを、ボールの後にこする。ダフリ・トップを減らす最短ルート。', reps: '30球', minutes: 15 },
  // ショートゲーム・パット・マネジメント（ラウンド分析・目標計画で使う）
  putt1m: { name: '1m パット連続入れ', where: '自宅・練習グリーン', tools: 'パターマット', how: '1m を連続 20 回入るまで。外したら0から。短い距離の不安を消す。', reps: '20回連続', minutes: 15 },
  puttLadder: { name: '距離感ラダー（5・10・15m）', where: '練習グリーン', tools: 'ボール3個', how: '5m/10m/15m に打ち、カップを越えて50cm以内に止める。3パットを減らす練習。', reps: '各距離 10球', minutes: 20 },
  chipLanding: { name: '落とし所チップ（キャリーとランの比率）', where: 'アプローチ練習場', tools: 'タオル', how: 'タオルを落とし所に置き、PW・AW・SW で転がり方を確認。1クラブ1つの打ち方で寄せる。', reps: '各 15球', minutes: 20 },
  bunkerLine: { name: 'バンカー：線を引いて砂を取る', where: 'バンカー練習場', tools: 'SW', how: 'ボールなしで砂に線を引き、線の手前5cmから入れて砂を飛ばす。毎回同じ場所に入れば脱出率が上がる。', reps: '20回 → 20球', minutes: 20 },
  teeTarget: { name: 'ターゲットを決めたティーショット練習', where: '練習場', tools: 'ドライバー', how: '練習場の2本の目印の間を「フェアウェイ」とし、ルーティンを決めて1球ずつ打つ。成功率を記録する。', reps: '20球', minutes: 20 },
  safeClub: { name: '安全クラブで刻む戦略練習', where: 'ラウンド・練習場', tools: 'UT・FW', how: 'OBの多いホールは UT や FW で刻むと決めておく。練習場では UT で「曲げない」ことだけを目的に打つ。', reps: '15球', minutes: 15 },
  wedge100: { name: '100ヤード以内の距離打ち分け', where: '練習場', tools: 'PW・AW・SW', how: '50/70/90 ヤードを振り幅（腰・肩・それ以上）で打ち分ける。パーオンとボギーオン率を上げる。', reps: '各 10球', minutes: 20 },
};

/* ---------------- 課題カタログ ---------------- */
// match(m, ctx) が true のとき課題として採用。sev は 0〜1 の深刻度
const ISSUES = [
  {
    id: 'tempo_fast', area: 'rhythm', title: '切り返しが急いでいる（テンポが速い）',
    match: (m) => m.tempo && m.tempo.value < 2.6, sev: (m) => (2.6 - m.tempo.value) / 0.8,
    why: 'トップが完成する前にダウンスイングが始まり、上半身から打ちにいっています。',
    effect: '手打ちになりやすく、引っかけ・プッシュ・当たりのばらつきが出ます。',
    fix: 'トップで一瞬「間」を作り、3：1 のリズムで振る。バックスイングをゆっくり大きく。',
    expected: '当たりが安定し、方向のばらつきが 2〜3割減ります。飛距離も芯に当たる分だけ伸びます。',
    drills: ['metronome', 'pauseTop'], weeks: 3, freq: 4,
    check: 'テンポ 2.7〜3.3：1 に入れば OK',
  },
  {
    id: 'tempo_slow', area: 'rhythm', title: 'バックスイングが遅すぎる・間延びしている',
    match: (m) => m.tempo && m.tempo.value > 3.6, sev: (m) => (m.tempo.value - 3.6) / 0.8,
    why: 'ゆっくり上げすぎて、切り返しで力みやすいリズムになっています。',
    effect: 'ダウンで手に力が入り、スピードが出ない・引っかけの原因に。',
    fix: 'バックスイングを「イチ・ニ」で上げる程度にして、全体の流れを止めない。',
    expected: 'スイングに勢いが生まれ、ヘッドスピードが 1〜2 m/s 上がる可能性があります。',
    drills: ['metronome'], weeks: 2, freq: 3, check: 'テンポ 3.4：1 以下',
  },
  {
    id: 'posture_loss', area: 'posture', title: 'インパクトで前傾が崩れる（起き上がり）',
    match: (m) => m.postureKeep && m.postureKeep.status !== 'good', sev: (m) => (m.postureKeep.value - 5) / 6,
    why: 'ダウンスイングで上体が起き上がり、アドレスの前傾角度を保てていません。',
    effect: 'トップ・プッシュ・シャンク、スライスの原因。ミート率が下がり飛距離をロスします。',
    fix: 'お尻の位置をアドレスの位置に残したまま、胸を地面に向けたままボールを打つ。',
    expected: '芯に当たる確率が上がり、ミート率 +0.03〜0.05（飛距離 5〜10 ヤード）が見込めます。',
    drills: ['wallButt', 'chairDrill'], weeks: 4, freq: 4, check: '前傾のズレ 5° 以内',
  },
  {
    id: 'early_ext', area: 'posture', title: '腰がボール側に突っ込む（アーリーエクステンション）',
    match: (m) => m.earlyExt && m.earlyExt.status !== 'good' && m.earlyExt.value > 0, sev: (m) => (m.earlyExt.value - 4) / 6,
    why: 'ダウンスイングで腰がボール方向へ出て、腕の通り道がなくなっています。',
    effect: '手元が詰まり、プッシュ・チーピン・シャンクが出やすくなります。',
    fix: 'お尻を後ろに引いたまま、左の腰を「後ろへ」回す意識で切り返す。',
    expected: '左右のミス（特に右へのプッシュ・左への急な引っかけ）が減り、方向性が安定します。',
    drills: ['chairDrill', 'wallButt'], weeks: 4, freq: 4, check: '腰の前方移動 4cm 以内',
  },
  {
    id: 'axis', area: 'axis', title: '軸がブレている（頭が大きく動く）',
    match: (m) => m.axis && m.axis.status !== 'good', sev: (m) => (m.axis.value - 5) / 6,
    why: 'スイング中に頭（軸）が上下・左右に動き、毎回同じ場所に戻れていません。',
    effect: 'ダフリ・トップなど打点のばらつきが大きくなります。',
    fix: '背骨を軸に「その場で回る」。頭の位置は動かしても 5cm 以内に。',
    expected: '打点が安定し、ダフリ・トップが半分程度に減ります。',
    drills: ['headWall', 'stickSway'], weeks: 3, freq: 4, check: '頭の移動 5cm 以内',
  },
  {
    id: 'sway', area: 'axis', title: '腰が右に流れる（スウェー）',
    match: (m) => m.hipSway && m.hipSway.value > 6, sev: (m) => (m.hipSway.value - 6) / 5,
    why: 'バックスイングで回転ではなく横移動になり、右腰が外へ逃げています。',
    effect: '捻転が浅くなりパワーをロス。戻りきれずに振り遅れ（右へのミス）も出ます。',
    fix: '右腰の位置を変えずに「右のお尻を後ろへ引く」ように回す。右ひざは正面を向けたまま。',
    expected: '捻転差が増えてヘッドスピードが上がり、振り遅れのプッシュ・スライスが減ります。',
    drills: ['stickSway', 'crossArm'], weeks: 3, freq: 4, check: 'スウェー 6cm 以内',
  },
  {
    id: 'knee', area: 'axis', title: 'トップで右ひざが伸びる',
    match: (m) => m.kneeFlex && m.kneeFlex.value > 8, sev: (m) => (m.kneeFlex.value - 8) / 8,
    why: '右ひざが伸びて腰が回りすぎ、下半身の踏ん張りがなくなっています。',
    effect: '捻転差が減り、前傾も崩れやすくなります。',
    fix: '右ひざの角度をアドレスのままキープしてバックスイング。右足の内側で踏ん張る。',
    expected: '下半身が安定し、捻転差とスイングの再現性が上がります。',
    drills: ['crossArm', 'wallButt'], weeks: 3, freq: 3, check: 'ひざの伸び 8° 以内',
  },
  {
    id: 'low_x', area: 'rotation', title: '捻転差が足りない（肩が回っていない／腰が回りすぎ）',
    match: (m) => m.xFactor && m.xFactor.value < 35, sev: (m) => (35 - m.xFactor.value) / 15,
    why: '肩と腰が一緒に回ってしまい、体の捻じれ（パワーの源）が作れていません。',
    effect: 'ヘッドスピードが上がらず、手で打つスイングになりがちです。',
    fix: '腰は 45° 程度で我慢し、肩を 90° 回す。背中がターゲットを向くまで。',
    expected: '捻転差が 10° 増えるとヘッドスピード +1〜2 m/s、飛距離 +5〜10 ヤードが目安です。',
    drills: ['crossArm', 'stickSway'], weeks: 6, freq: 4, check: '捻転差 35° 以上',
  },
  {
    id: 'weight_back', area: 'weight', title: '体重移動が不足（インパクトで右足体重）',
    match: (m) => m.weightImpact && m.weightImpact.value < 62, sev: (m) => (62 - m.weightImpact.value) / 20,
    why: '切り返しで左足に乗れず、右足に体重が残ったまま打っています。',
    effect: 'すくい打ち・ダフリ・トップ、弱々しい高い球（飛ばない）の原因です。',
    fix: '切り返しは「左足を踏む」ことから始める。フィニッシュで左足一本で立つ。',
    expected: 'ダフリが減り、ハンドファーストで当たって飛距離 +5〜15 ヤード、ボールが強くなります。',
    drills: ['stepDrill', 'finishHold', 'impactBag'], weeks: 4, freq: 4, check: 'インパクト左足 65% 以上',
  },
  {
    id: 'reverse', area: 'weight', title: 'トップで左足に体重が乗っている（リバースピボット）',
    match: (m) => m.weightTop && m.weightTop.value > 52, sev: (m) => (m.weightTop.value - 52) / 15,
    why: 'バックスイングで体重が左に残り、ダウンで逆に右へ戻ってしまう動きです。',
    effect: '飛距離不足・スライス・トップが出やすくなります。',
    fix: 'バックスイングで右股関節に体重を乗せる（右のお尻に体重が乗る感覚）。',
    expected: '正しい体重移動の土台ができ、飛距離と当たりの厚さが改善します。',
    drills: ['stepDrill', 'stickSway'], weeks: 4, freq: 3, check: 'トップ左足 45% 以下',
  },
  {
    id: 'ott', area: 'path', title: '軌道がアウトサイドイン（外から下りてくる）',
    match: (m) => m.handPath && m.handPath.value > 2, sev: (m) => (m.handPath.value - 2) / 8,
    why: '切り返しで右肩が前に出て、クラブが外側から下りてきています。',
    effect: 'スライス・引っかけ（プル）の一番の原因。ボールがつかまらず飛距離も落ちます。',
    fix: '切り返しで右肘を体の前（右腰の前）に下ろす。背中をターゲットに向けたまま下ろし始める。',
    expected: 'スライス幅が半分程度に減り、フェアウェイキープ率 +10〜15% が見込めます。',
    drills: ['gateDrill', 'rightElbow', 'pumpDrill'], weeks: 6, freq: 4, check: '手元の通り道 +2cm 以下',
  },
  {
    id: 'too_inside', area: 'path', title: '軌道がインサイドアウト過多（内側から入りすぎ）',
    match: (m) => m.handPath && m.handPath.value < -12, sev: (m) => (-12 - m.handPath.value) / 8,
    why: 'クラブが寝て内側から下りすぎ、右へ振り抜いています。',
    effect: 'プッシュアウト・チーピン（急な左）・ダフリの原因になります。',
    fix: '体の回転を止めずに、左へ振り抜く。フォローで手元を左腰の方へ。',
    expected: '左右の大きなミスが減り、ドローの曲がり幅が安定します。',
    drills: ['faceSquare', 'gateDrill'], weeks: 4, freq: 3, check: '手元の通り道 −10cm 以内',
  },
  {
    id: 'sequence', area: 'speed', title: '切り返しの順番が逆（上半身・腕から動く）',
    match: (m) => m.sequence && m.sequence.status === 'bad', sev: () => 0.6,
    why: 'ダウンスイングを腕や肩から始めていて、下半身のパワーがクラブに伝わっていません。',
    effect: '飛距離不足・アウトサイドイン・引っかけの原因になります。',
    fix: '切り返しは「左足を踏む → 腰 → 肩 → 腕」の順。腕は最後に勝手に下りてくる。',
    expected: 'ヘッドスピード +1〜3 m/s、スイングが楽になり再現性も上がります。',
    drills: ['pumpDrill', 'stepDrill'], weeks: 4, freq: 4, check: '腰→肩→腕の順に加速',
  },
  {
    id: 'cast', area: 'speed', title: '力を使うのが早い（打ち急ぎ・アーリーリリース）',
    match: (m) => m.speedTiming && m.speedTiming.value < 0.55, sev: (m) => (0.6 - m.speedTiming.value) / 0.2,
    why: '切り返し直後から手でクラブを振っていて、インパクト前にスピードを使い切っています。',
    effect: '飛ばない・ダフる・すくい打ちになり、高く弱い球が出ます。',
    fix: 'ダウンスイングの前半は「下ろすだけ」、腰の高さから一気に加速させる。',
    expected: 'インパクトでヘッドが加速し、同じ力で飛距離 +10 ヤード前後が見込めます。',
    drills: ['lagDrill', 'pumpDrill'], weeks: 5, freq: 4, check: '加速のピークがダウンの 60% 以降',
  },
  {
    id: 'face_open', area: 'ball', title: 'フェースが開いて当たっている（スライス・プッシュ）',
    match: (m) => m.faceControl && m.faceControl.status !== 'good' && m.faceControl.faceDir > 0, sev: (m) => (m.faceControl.status === 'bad' ? 0.8 : 0.5),
    why: 'インパクトでフェースが軌道に対して開いています（グリップが弱い・ローテーション不足など）。',
    effect: '右への曲がり・プッシュ。飛距離ロスと OB の原因です。',
    fix: 'グリップをやや強め（左手ナックル3つ）にし、フォローで左手の甲を地面に向けるように返す。',
    expected: 'スライス幅が減り、OB・ペナルティが 1 ラウンド 1〜2 打減る可能性があります。',
    drills: ['gripCheck', 'faceSquare'], weeks: 3, freq: 4, check: '球筋がストレート〜軽いフェードに',
  },
  {
    id: 'face_closed', area: 'ball', title: 'フェースが閉じて当たっている（フック・引っかけ）',
    match: (m) => m.faceControl && m.faceControl.status !== 'good' && m.faceControl.faceDir < 0, sev: (m) => (m.faceControl.status === 'bad' ? 0.8 : 0.5),
    why: 'インパクトでフェースが閉じています（グリップが強すぎる・手首を返しすぎ）。',
    effect: '左への急なミス（チーピン）・引っかけで OB に。',
    fix: 'グリップをややウィーク（左手ナックル2つ）に。体の回転を止めずに振り抜き、手首で返さない。',
    expected: '左の大きなミスが減り、安心して振り切れるようになります。',
    drills: ['gripCheck', 'faceSquare'], weeks: 3, freq: 4, check: '球筋がストレート〜軽いドローに',
  },
  {
    id: 'launch_low', area: 'ball', title: '打ち出しが低い',
    match: (m) => m.launch && (m.launch.launchLevel === 'low' || (typeof m.launch.value === 'number' && m.launch.status !== 'good' && m.launch.value < 12)), sev: () => 0.5,
    why: 'ボール位置が右すぎる・上から打ち込みすぎ・ティーが低いなどで打ち出しが低くなっています。',
    effect: 'キャリーが出ず飛距離をロスします（特にドライバー）。',
    fix: 'ドライバーはボール位置を左かかと線上、ティーを高めにしてアッパー軌道で打つ。',
    expected: '適正な打ち出しでキャリー +5〜15 ヤードが見込めます。',
    drills: ['teeHeight'], weeks: 2, freq: 3, check: '打ち出しが適正範囲に',
  },
  {
    id: 'launch_high', area: 'ball', title: '打ち出しが高すぎる（すくい打ち）',
    match: (m) => m.launch && (m.launch.launchLevel === 'high' || (typeof m.launch.value === 'number' && m.launch.status !== 'good' && m.launch.value > 18)), sev: () => 0.5,
    why: 'インパクトで手首がほどけてロフトが増えています（すくい打ち）。',
    effect: '吹け上がって飛ばない・風に弱い球になります。',
    fix: 'インパクトで手が左太ももの前にある「ハンドファースト」の形を作る。',
    expected: '強い球になり、アイアンで 1 番手分（10 ヤード）飛ぶようになることもあります。',
    drills: ['impactBag', 'stepDrill'], weeks: 3, freq: 3, check: '打ち出しが適正範囲に',
  },
  {
    id: 'contact', area: 'ball', title: '芯に当たっていない（ダフリ・トップ・打点のズレ）',
    match: (m) => m.contact && m.contact.status === 'bad', sev: () => 0.6,
    why: '最下点や打点が毎回ずれています。軸のブレや体重移動が原因のことが多いです。',
    effect: '飛距離と方向が安定せず、スコアに直結します。',
    fix: 'ボールの先の芝（マーカー）を打つ意識で、左足体重のまま振り抜く。',
    expected: 'ミート率が上がり、同じスイングで飛距離・方向ともに安定します。',
    drills: ['coinMeet', 'headWall'], weeks: 3, freq: 4, check: '10球中 7球以上が芯',
  },
];

/** スイング解析結果 → コーチレポート */
export function coachReport(analysis, { goal = null } = {}) {
  const m = Object.fromEntries(analysis.metrics.map((x) => [x.key, x]));
  const found = ISSUES.filter((it) => { try { return it.match(m); } catch { return false; } })
    .map(({ match, sev, ...it }) => ({ ...it, severity: Math.max(0.15, Math.min(1, sev(m) || 0.4)) }))
    .sort((a, b) => b.severity - a.severity);

  // 同じエリアの重複は深刻なほうだけ残す（例：起き上がりと突っ込み）
  const seen = new Set();
  const issues = [];
  for (const it of found) {
    if (seen.has(it.area) && it.area !== 'ball') continue;
    seen.add(it.area); issues.push(it);
  }

  const strengths = analysis.metrics.filter((x) => x.status === 'good' && !x.info).map((x) => x.label.replace(/（.*?）/g, ''));
  const top = issues.slice(0, 3);

  const weeks = top.length ? Math.max(...top.map((i) => i.weeks)) : 2;
  const prescription = top.map((it, idx) => ({
    issueId: it.id, title: it.title, priority: idx + 1,
    drills: it.drills.filter((d) => DRILLS[d]).map((d) => ({ id: d, ...DRILLS[d] })),
    weeks: it.weeks, perWeek: it.freq, check: it.check,
  }));
  const minutesPerSession = Math.min(60, prescription.reduce((a, p) => a + p.drills.reduce((x, d) => x + (d.minutes || 0), 0), 0) || 20);

  let headline;
  if (!top.length) headline = '大きな課題は見つかりませんでした。今のスイングを再現できるよう、ラウンドの数字（パット・寄せ）を伸ばす段階です。';
  else headline = `最優先は「${top[0].title.replace(/（.*?）/g, '')}」。ここを直すと${top[0].expected.replace(/。$/, '')}。`;

  return {
    headline, strengths, issues: top, otherIssues: issues.slice(3),
    prescription, weeks, minutesPerSession,
    sessionsPerWeek: top.length ? Math.max(...top.map((i) => i.freq)) : 2,
    goalNote: goal?.target ? `目標「${goal.label || `スコア ${goal.target}`}」に向けて、この課題を ${weeks} 週間で改善するのが近道です。` : null,
  };
}

export { ISSUES };
