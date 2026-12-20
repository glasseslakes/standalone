"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;

const W = 1800, H = 1200;
const keys = {};
let started = false, last = 0, dialog = null, paused = false, camera = { x: 0, y: 0 };
let xp = 0, nextXp = 100, skillPoints = 0, questStage = 0, goblinsKilled = 0;
const touchMove={x:0,y:0};
let insideHouse = null;
let insideCastle = null;
let insideNest = null;
let chestOpened = false;
let wifeRescued = false;
let endingScene = null;
let endingComplete = false;
let deathSnapshot = null;
const interiorPos={x:160,y:480};
const castlePos={x:160,y:480};
const nestPos={x:160,y:480};
const nestChest={x:160,y:140};
const houseLoot=new Map();
let gameTime = 0;

const player = { x: 760, y: 760, r: 14, speed: 175, dir: 1, dirY: 0, attack: 0, attackCd: 0,
  level: 1, strength: 20, stamina: 100, maxStamina: 100, health: 100, maxHealth: 100,
  invulnerable: 0, hitAnim: 0, hitFlash: 0, hitDirX: 0, hitDirY: 0,
  horse: false, moving: false, walk: 0,
  coins: 0, apples: 0, potions: 0, armor: 0, maxArmor: 100,
  weapon: "Базовый меч", weaponDamage: 8 };

const structures = [
  { type:"house", x:250, y:330, w:170, h:110, style:0 }, { type:"house", x:430, y:280, w:150, h:100, style:1 },
  { type:"house", x:300, y:500, w:150, h:100, style:2 }, { type:"well", x:520, y:440 },
  { type:"house", x:1300,y:350,w:170,h:110,style:1 }, { type:"house",x:1480,y:320,w:150,h:100,style:2 },
  { type:"house",x:1360,y:520,w:150,h:100,style:0 }, { type:"house",x:760,y:920,w:160,h:110,style:2 },
  { type:"house",x:940,y:970,w:150,h:100,style:1 }, { type:"well",x:1020,y:900 },
  { type:"castle", x:835, y:90, w:310,h:210 }, { type:"castle", x:1450,y:825,w:240,h:170 },
  { type:"cave", x:110,y:1030,w:210,h:130 }
];

const npcs = [
  { id:"prince", name:"Князь Вадим", x:860, y:260, r:15, kind:"prince", talk:0 },
  { id:"peasant1", name:"Крестьянин", x:360, y:440, r:12, kind:"peasant", talk:0 },
  { id:"peasant2", name:"Кузнец", x:1450, y:430, r:12, kind:"peasant", talk:0 },
  { id:"peasant3", name:"Крестьянинка", x:850, y:1010, r:12, kind:"peasant", talk:0 },
];
const startingNpcPositions=npcs.map(npc=>({x:npc.x,y:npc.y}));
const wifeNpc={id:"wife",name:"Леди Елена",x:1500,y:1040,r:14,kind:"wife",talk:0};

let enemies = [];
let drops = [];
let damageNumbers = [];
function addGoblin(x,y) { enemies.push({ type:"goblin", x,y,r:12,health:45,maxHealth:45,speed:75,damage:3,hit:0,hitFlash:0,attackCd:0,attackAnim:0,homeX:x,homeY:y,alive:true,angle:Math.random()*6.28,walkPhase:Math.random()*6.28,facingX:-1,facingY:0 }); }
function addKnight(x,y) { enemies.push({ type:"knight", x,y,r:15,health:80,maxHealth:80,speed:65,damage:7,hit:0,hitFlash:0,attackCd:0,attackAnim:0,homeX:x,homeY:y,alive:true,angle:0,walkPhase:Math.random()*6.28,facingX:-1,facingY:0 }); }
function spawnEnemies(){
  enemies.length=0;
  for(let i=0;i<26;i++) addGoblin(1120+Math.random()*600,650+Math.random()*500);
  [[760,130],[790,290],[840,360],[930,380],[1030,380],[1140,360],[1200,290],[1220,170],[1130,35],[860,35]].forEach(p=>addKnight(p[0],p[1]));
}
spawnEnemies();

const horses = [{x:640,y:320},{x:1210,y:780},{x:900,y:560}];
const startingHorsePositions=horses.map(horse=>({x:horse.x,y:horse.y}));

const goblinBoss={
  x:160,y:230,r:23,health:180,maxHealth:180,damage:16,hit:0,hitFlash:0,alive:true,
  attackCd:0,attackAnim:0,phase:0
};

function resize() {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
}
addEventListener("resize", resize);
resize();

addEventListener("keydown", e => {
  if(deathSnapshot){
    if(e.key==="Escape")e.preventDefault();
    return;
  }
  keys[e.key.toLowerCase()] = true;
  if (e.key === "Escape") {
    e.preventDefault();
    if (!document.getElementById("shop").classList.contains("hidden")) {
      closeShop();
      return;
    }
    if (insideHouse) exitHouse();
    if (insideCastle) exitCastle();
    if (insideNest) exitNest();
    showMainMenu();
    return;
  }
  if (e.key.toLowerCase() === "p" && !e.repeat) {
    e.preventDefault();
    toggleShop();
  }
  if (e.key === " " && !dialog) attack();
  if (e.key.toLowerCase() === "e" && !e.repeat) performInteract();
  if (["w","a","s","d"," "].includes(e.key.toLowerCase())) e.preventDefault();
});
addEventListener("keyup", e => keys[e.key.toLowerCase()] = false);
canvas.addEventListener("mousedown", () => { if(started && !paused && !dialog) attack(); });

function performInteract(){
  if(!started||paused)return;
  if(dialog)advanceDialog();
  else interact();
}

const joystickBase=document.getElementById("joystickBase");
const joystickStick=document.getElementById("joystickStick");
let joystickPointer=null;

function moveJoystick(event){
  const bounds=joystickBase.getBoundingClientRect();
  const centerX=bounds.left+bounds.width/2;
  const centerY=bounds.top+bounds.height/2;
  const maxRadius=bounds.width*.32;
  let dx=event.clientX-centerX;
  let dy=event.clientY-centerY;
  const distance=Math.hypot(dx,dy);
  if(distance>maxRadius){dx=dx/distance*maxRadius;dy=dy/distance*maxRadius;}
  touchMove.x=dx/maxRadius;
  touchMove.y=dy/maxRadius;
  joystickStick.style.transform=`translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}

joystickBase.addEventListener("pointerdown",event=>{
  event.preventDefault();
  joystickPointer=event.pointerId;
  joystickBase.setPointerCapture(joystickPointer);
  moveJoystick(event);
});
joystickBase.addEventListener("pointermove",event=>{
  if(event.pointerId===joystickPointer)moveJoystick(event);
});
function releaseJoystick(event){
  if(event.pointerId!==joystickPointer)return;
  joystickPointer=null;
  touchMove.x=0;touchMove.y=0;
  joystickStick.style.transform="translate(-50%,-50%)";
}
joystickBase.addEventListener("pointerup",releaseJoystick);
joystickBase.addEventListener("pointercancel",releaseJoystick);

const touchAttack=document.getElementById("touchAttack");
touchAttack.addEventListener("pointerdown",event=>{
  event.preventDefault();
  if(started&&!paused&&!dialog)attack();
});
document.getElementById("touchInteract").addEventListener("pointerdown",event=>{
  event.preventDefault();
  performInteract();
});
document.getElementById("touchShop").addEventListener("pointerdown",event=>{
  event.preventDefault();
  if(started)toggleShop();
});

function advanceDialog() {
  if (!dialog) return;
  const el = document.getElementById("dialog");
  dialog.pos++;
  if (dialog.pos < dialog.lines.length) {
    showDialog();
  } else {
    const onComplete = dialog.onComplete;
    dialog = null;
    el.classList.add("hidden");
    if (typeof onComplete === "function") onComplete();
    updateQuest();
  }
}

function showMainMenu() {
  dialog = null;
  paused = false;
  started = false;
  deathSnapshot = null;
  endingScene = null;
  endingComplete = false;
  insideHouse = null;
  insideCastle = null;
  insideNest = null;
  document.getElementById("dialog").classList.add("hidden");
  document.getElementById("upgrade").classList.add("hidden");
  document.getElementById("interactHint").classList.add("hidden");
  document.getElementById("deathScreen").classList.add("hidden");
  document.getElementById("endingScreen").classList.add("hidden");
  document.getElementById("hud").classList.remove("hidden");
  document.getElementById("inventory").classList.remove("hidden");
  document.getElementById("touchControls").classList.remove("hidden");
  document.getElementById("start").classList.remove("hidden");
}

function updateDeathMenu(){
  document.getElementById("deathHealth").textContent=player.health+" / "+player.maxHealth;
  document.getElementById("deathQuest").textContent=document.getElementById("questText").textContent;
  document.getElementById("deathCoins").textContent=player.coins;
  document.getElementById("deathApples").textContent=player.apples;
  document.getElementById("deathUpgrades").textContent=
    "Ур. "+player.level+"; сила "+player.strength+"; здоровье "+player.maxHealth+
    "; выносливость "+player.maxStamina+"; очки навыков "+skillPoints;
  document.getElementById("deathEquipment").textContent=
    player.weapon+" ("+player.weaponDamage+"); броня "+player.armor+" / "+player.maxArmor;
  const canContinue=player.coins>=30;
  document.getElementById("deathContinueButton").disabled=!canContinue;
  document.getElementById("deathMessage").textContent=canContinue
    ?"Продолжение сохранит достижения и прогресс."
    :"Для продолжения нужно 30 монет. Начать заново можно бесплатно.";
}

function openDeathMenu(){
  if(deathSnapshot)return;
  deathSnapshot={
    area:insideNest?"nest":insideCastle?"castle":insideHouse?"house":"world",
    x:player.x,y:player.y,
    roomX:insideNest?nestPos.x:insideCastle?castlePos.x:insideHouse?interiorPos.x:0,
    roomY:insideNest?nestPos.y:insideCastle?castlePos.y:insideHouse?interiorPos.y:0,
    house:insideHouse,castle:insideCastle
  };
  player.health=0;
  player.moving=false;
  player.attack=0;
  for(const key in keys)keys[key]=false;
  touchMove.x=0;touchMove.y=0;joystickPointer=null;
  joystickStick.style.transform="translate(-50%,-50%)";
  paused=true;
  document.getElementById("dialog").classList.add("hidden");
  document.getElementById("shop").classList.add("hidden");
  document.getElementById("upgrade").classList.add("hidden");
  document.getElementById("deathScreen").classList.remove("hidden");
  updateHud();
  updateDeathMenu();
}

function continueAfterDeath(){
  if(!deathSnapshot)return;
  if(player.coins<30){updateDeathMenu();return;}
  const saved=deathSnapshot;
  player.coins-=30;
  player.health=player.maxHealth;
  player.invulnerable=2.2;
  player.hitAnim=0;player.hitFlash=0;
  player.attack=0;player.attackCd=0;player.moving=false;
  insideHouse=saved.area==="house"?saved.house:null;
  insideCastle=saved.area==="castle"?saved.castle:null;
  insideNest=saved.area==="nest"?{type:"goblinNest"}:null;
  if(saved.area==="nest"){nestPos.x=saved.roomX;nestPos.y=saved.roomY;}
  else if(saved.area==="castle"){castlePos.x=saved.roomX;castlePos.y=saved.roomY;}
  else if(saved.area==="house"){interiorPos.x=saved.roomX;interiorPos.y=saved.roomY;}
  else{player.x=saved.x;player.y=saved.y;}
  deathSnapshot=null;paused=false;started=true;
  document.getElementById("deathScreen").classList.add("hidden");
  document.getElementById("hud").classList.remove("hidden");
  document.getElementById("inventory").classList.remove("hidden");
  document.getElementById("touchControls").classList.remove("hidden");
  updateHud();
  toast("Вы вернулись за 30 монет. Прогресс сохранён");
}

function restartGame(){
  deathSnapshot=null;
  Object.assign(player,{
    x:760,y:760,r:14,speed:175,dir:1,dirY:0,attack:0,attackCd:0,
    level:1,strength:20,stamina:100,maxStamina:100,health:100,maxHealth:100,
    invulnerable:0,hitAnim:0,hitFlash:0,hitDirX:0,hitDirY:0,
    horse:false,horseRef:null,moving:false,walk:0,
    coins:0,apples:0,potions:0,armor:0,maxArmor:100,weapon:"Базовый меч",weaponDamage:8
  });
  xp=0;nextXp=100;skillPoints=0;questStage=0;goblinsKilled=0;
  drops.length=0;
  damageNumbers.length=0;
  insideHouse=null;insideCastle=null;insideNest=null;
  chestOpened=false;wifeRescued=false;endingScene=null;endingComplete=false;
  interiorPos.x=160;interiorPos.y=480;
  castlePos.x=160;castlePos.y=480;
  nestPos.x=160;nestPos.y=480;
  houseLoot.clear();
  const rescuedWifeIndex=npcs.indexOf(wifeNpc);
  if(rescuedWifeIndex>=0)npcs.splice(rescuedWifeIndex,1);
  for(let i=0;i<npcs.length;i++){
    const npc=npcs[i],position=startingNpcPositions[i];
    npc.x=position.x;npc.y=position.y;npc.talk=0;npc.walk=0;npc.phase=0;
    delete npc.baseX;delete npc.baseY;
  }
  wifeNpc.x=1500;wifeNpc.y=1040;wifeNpc.talk=0;wifeNpc.walk=0;wifeNpc.phase=0;
  for(let i=0;i<horses.length;i++){
    horses[i].x=startingHorsePositions[i].x;
    horses[i].y=startingHorsePositions[i].y;
    horses[i].ridden=false;
  }
  spawnEnemies();
  goblinBoss.x=160;goblinBoss.y=230;goblinBoss.health=goblinBoss.maxHealth;
  goblinBoss.alive=true;goblinBoss.hit=0;goblinBoss.hitFlash=0;
  goblinBoss.attackCd=0;goblinBoss.attackAnim=0;goblinBoss.phase=0;
  gameTime=0;camera.x=0;camera.y=0;
  for(const key in keys)keys[key]=false;
  touchMove.x=0;touchMove.y=0;joystickPointer=null;
  joystickStick.style.transform="translate(-50%,-50%)";
  started=true;paused=false;dialog=null;
  document.getElementById("start").classList.add("hidden");
  document.getElementById("dialog").classList.add("hidden");
  document.getElementById("shop").classList.add("hidden");
  document.getElementById("upgrade").classList.add("hidden");
  document.getElementById("deathScreen").classList.add("hidden");
  document.getElementById("endingScreen").classList.add("hidden");
  document.getElementById("interactHint").classList.add("hidden");
  document.getElementById("hud").classList.remove("hidden");
  document.getElementById("inventory").classList.remove("hidden");
  document.getElementById("touchControls").classList.remove("hidden");
  updateQuest();
  updateHud();
  document.getElementById("skillPoints").textContent=skillPoints;
  document.getElementById("strengthValue").textContent="Урон: "+player.strength;
  document.getElementById("staminaValue").textContent="Запас: "+player.maxStamina;
  document.getElementById("healthValue").textContent="Запас: "+player.maxHealth;
  toast("Вы пали — новое прохождение началось");
}

function exitHouse() {
  if (!insideHouse) return;
  player.x = insideHouse.x + insideHouse.w * 0.43;
  player.y = insideHouse.y + insideHouse.h + 45;
  insideHouse = null;
  toast("Вы вышли из дома");
}

function enterCastle(castle){
  insideCastle=castle;
  castlePos.x=160;
  castlePos.y=480;
  toast("Внутри Северного замка");
}

function exitCastle(){
  if(!insideCastle)return;
  player.x=insideCastle.x+insideCastle.w/2;
  player.y=insideCastle.y+insideCastle.h+45;
  insideCastle=null;
  toast("Вы вышли из замка");
}

function enterNest(){
  if(questStage<2){
    toast("Путь закрыт: сначала очистите болото");
    return;
  }
  insideNest={type:"goblinNest"};
  nestPos.x=160;
  nestPos.y=480;
  toast("Вход в замок-гнездо");
}

function exitNest(){
  if(!insideNest)return;
  player.x=1500;
  player.y=1040;
  insideNest=null;
  toast("Вы вышли из гнезда");
}

function randomHouseLoot(house){
  if(houseLoot.has(house)) return houseLoot.get(house);
  const loot=[
    {type:"coin", x:70, y:180, amount:1+Math.floor(Math.random()*5), taken:false},
    {type:"apple", x:225, y:220, taken:false}
  ];
  if(Math.random()<0.6) loot.push({type:"coin", x:150, y:340, amount:1+Math.floor(Math.random()*5), taken:false});
  if(Math.random()<0.35) loot.push({type:"armor", x:225, y:430, taken:false});
  houseLoot.set(house,loot);
  return loot;
}

function collectNearestLoot(){
  if(!insideHouse) return false;
  const loot=randomHouseLoot(insideHouse);
  let nearest=null,dist=42;
  for(const item of loot){
    if(item.taken)continue;
    const d=Math.hypot(item.x-interiorPos.x,item.y-interiorPos.y);
    if(d<dist){dist=d;nearest=item;}
  }
  if(!nearest)return false;
  nearest.taken=true;
  if(nearest.type==="coin"){
    player.coins+=nearest.amount;
    toast("Монеты "+nearest.amount+": +"+nearest.amount);
  }else if(nearest.type==="apple"){
    player.apples++;
    toast("Найдено яблоко");
  }else{
    player.armor=player.maxArmor;
    toast("Найдена кольчуга");
  }
  updateHud();
  return true;
}

function interact() {
  if (insideNest) {
    const chestDistance=Math.hypot(nestPos.x-nestChest.x,nestPos.y-nestChest.y);
    if(chestDistance<65){
      if(goblinBoss.alive){
        toast("Сундук запечатан — сначала одолейте вождя");
      }else if(!chestOpened){
        chestOpened=true;
        dialog={lines:[
          ["Сэр Роланд","Замок открылся... Елена, я здесь!"],
          ["Леди Елена","Роланд! Вождь запер меня в сундуке. Помоги выбраться."],
          ["Сэр Роланд","Держись за меня. Мы уходим домой."]
        ],pos:0,onComplete:()=>{
          wifeRescued=true;
          questStage=4;
          if(!npcs.includes(wifeNpc))npcs.push(wifeNpc);
          updateQuest();
          startEnding();
        }};
        showDialog();
      }else if(!wifeRescued){
        toast("Елена уже выбралась из сундука");
      }
    }else if(nestPos.y>510) exitNest();
    return;
  }

  if (insideCastle) {
    if (Math.hypot(castlePos.x-160,castlePos.y-150)<90) {
      if (questStage===0) {
        dialog={lines:[
          ["Князь Вадим","Роланд... Я слышал о твоём несчастье."],
          ["Князь Вадим","Елена держится в крепости на тёмном болоте. Без твоей помощи её не освободить."],
          ["Князь Вадим","Пройди болото и убей четырнадцать гоблинов."],
          ["Сэр Роланд","Я найду Елену. Это мой долг и моя клятва."]
        ],pos:0,onComplete:()=>{
          questStage=1;
          toast("Новый этап: очистить болото");
          updateQuest();
        }};
        showDialog();
      } else if (questStage===4) {
        dialog={lines:[["Князь Вадим","Ты победил чёрную нечисть. Наше королевство свободно!"]],pos:0};
        showDialog();
      } else {
        dialog={lines:[
          ["Князь Вадим","Болото находится на юго-западе."],
          ["Князь Вадим","Очисти болото и пройди к замку-гнезду."]
        ],pos:0};
        showDialog();
      }
    } else if (castlePos.y>510) {
      exitCastle();
    }
    return;
  }

  if (insideHouse) {
    if(collectNearestLoot()) return;
    const atDoor=interiorPos.y>=510&&interiorPos.x>=135&&interiorPos.x<=195;
    if(atDoor) exitHouse();
    return;
  }

  for (const horse of horses) {
    if (!player.horse && !horse.ridden && Math.hypot(horse.x-player.x,horse.y-player.y)<28) {
      player.horse=true;
      horse.ridden=true;
      player.horseRef=horse;
      toast("Вы сели на лошадь");
      return;
    }
  }
  if (player.horse && player.horseRef) {
    player.horseRef.x=player.x;
    player.horseRef.y=player.y;
    player.horseRef.ridden=false;
    player.horse=false;
    player.horseRef=null;
    toast("Вы слезли с лошади");
    return;
  }

  for (const castle of structures) {
    if (castle.type !== "castle") continue;
    const doorX=castle.x+castle.w/2;
    const doorY=castle.y+castle.h;
    if (Math.hypot(doorX-player.x,doorY-player.y)<75) {
      if(castle.x>1400){
        enterNest();
        return;
      }
      enterCastle(castle);
      return;
    }
  }

  for (const house of structures) {
    if (house.type !== "house") continue;
    const doorX = house.x + house.w * 0.43;
    const doorY = house.y + house.h;
    if (Math.hypot(doorX-player.x, doorY-player.y) < 65) {
      insideHouse = house;
      interiorPos.x=160;
      interiorPos.y=480;
      randomHouseLoot(house);
      toast("Внутри дома");
      return;
    }
  }

  let nearest = null, dist = 70;
  for (const npc of npcs) {
    const d = Math.hypot(npc.x-player.x,npc.y-player.y);
    if (d < dist) { dist=d; nearest=npc; }
  }
  if (!nearest) return;
  if (nearest.id === "prince") {
    if (questStage===0) {
      dialog={lines:[
        ["Страж замка","Князь ждёт тебя в тронном зале."],
        ["Страж замка","Войди через центральные ворота и найди его внутри."]
      ],pos:0};
    } else if (questStage===4) {
      dialog = {lines:[["Князь Вадим","Ты победил чёрную нечисть. Наше королевство свободно!"]], pos:0};
    } else {
      dialog = {lines:[
        ["Князь Вадим","Болото находится на юго-западе. Там осталось немало гоблинов."],
        ["Князь Вадим","Не торопись: долгий путь и поединки требуют выносливости."]
      ],pos:0};
    }
  } else if (nearest.id === "wife") {
    if (questStage>=3) {
      dialog={lines:[
        ["Леди Елена","Роланд?! Я знала, что ты придёшь."],
        ["Сэр Роланд","Никто не сможет разлучить нас снова."],
        ["Леди Елена","Твоя клятва спасла меня — и всё королевство."]
      ],pos:0,onComplete:()=>{
        questStage=4;
        toast("ПУТЬ ЗАВЕРШЁН");
        updateQuest();
      }};
    } else {
      dialog={lines:[["Леди Елена","Я здесь пленница. Скорее найдите способ открыть решётку!"]],pos:0};
    }
  } else if (nearest.id==="peasant1") {
    dialog={lines:[
      ["Крестьянин Мартин","Роланд, не вступай в редкие стычки без выносливости. Гоблины бьют стаей."],
      ["Крестьянин Мартин","Если гоблины окружат тебя, отступи и выманивай их по одному."],
      questStage===0
        ? ["Крестьянин Мартин","Сначала найдём князя в Северном замке. От него начнётся наше спасение."]
        : questStage===1
          ? ["Крестьянин Мартин","На болотах видели Леди Елену. Освободи путь метким клинком."]
          : ["Крестьянин Мартин","Крепость уже близко. Пусть твой меч не дрогнет."]
    ],pos:0};
  } else if (nearest.id==="peasant2") {
    dialog={lines:[
      ["Кузнец Бран","Качай силу в меню уровня — у сильного клинка больше шансов пробить броню."],
      ["Кузнец Бран","Лошади у дороги помогут быстро пересечь поля и болота."],
      questStage>=3
        ? ["Кузнец Бран","Если Елена здесь — у нашей деревни появился новый день."]
        : ["Кузнец Бран","Держи клинок перед собой и не позволяй врагам окружить тебя."]
    ],pos:0};
  } else {
    dialog={lines:[
      ["Крестьянинка Анна","Гоблины забрали фонари с дальнего поля ещё прошлой ночью."],
      ["Крестьянинка Анна","В домах можно укрыться от дождя. Вода на болотах в эту ночь особенно мрачна."],
      questStage===4
        ? ["Крестьянинка Анна","Слава тебе, Роланд! Теперь мы снова можем спокойно заснуть."]
        : ["Крестьянинка Анна","Поторопись: чем дальше Елена ждёт, тем ближе к замку собираются рыцари-гоблины."]
    ],pos:0};
  }
  showDialog();
}

function showDialog() {
  if (!dialog) return;
  const el=document.getElementById("dialog");
  el.classList.remove("hidden");
  const line=dialog.lines[dialog.pos];
  document.getElementById("speaker").textContent=line[0];
  document.getElementById("dialogText").textContent=line[1];
  if(dialog.pos===0) updateQuest();
}

function updateQuest() {
  const qt=document.getElementById("questText");
  if(questStage===0) qt.textContent="Найти князя в Северном замке";
  if(questStage===1) qt.textContent="Очистить болото от гоблинов: "+goblinsKilled+" / 14";
  if(questStage===2) qt.textContent="Победить гоблинского вождя в гнезде";
  if(questStage===3) qt.textContent="Открыть сундук и спасти Елену";
  if(questStage===4) qt.textContent="Задание выполнено";

  const progress=document.getElementById("questProgress");
  if(progress){
    progress.innerHTML="";
    for(let i=0;i<5;i++){
      const step=document.createElement("span");
      step.className="quest-step";
      if(i<questStage) step.classList.add("done");
      if(i===questStage && questStage<4) step.classList.add("current");
      progress.appendChild(step);
    }
  }
}

function toast(text) {
  const t=document.getElementById("toast");
  t.textContent=text;t.classList.add("show");
  clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove("show"),2200);
}

function animatePlayerHit(attackerX,attackerY,targetX,targetY){
  const dx=targetX-attackerX,dy=targetY-attackerY;
  const distance=Math.hypot(dx,dy)||1;
  player.hitDirX=dx/distance;
  player.hitDirY=dy/distance;
  player.hitAnim=.28;
  player.hitFlash=.18;
}

function attackRangeBonus(){
  if(player.weaponDamage>=13)return 4;
  if(player.weaponDamage>=10)return 2;
  return 0;
}

function attack() {
  if(player.attackCd>0) return;
  player.attack=.22; player.attackCd=.38;
  const rangeBonus=attackRangeBonus();
  if(insideNest&&goblinBoss.alive){
    if(Math.hypot(goblinBoss.x-nestPos.x,goblinBoss.y-nestPos.y)<goblinBoss.r+50+rangeBonus){
      goblinBoss.health-=player.weaponDamage;
      goblinBoss.hit=.18;
      goblinBoss.hitFlash=.16;
      spawnDamageNumber(player.weaponDamage,goblinBoss.x,goblinBoss.y,"nest");
      if(goblinBoss.health<=0){
        goblinBoss.alive=false;
        dropEnemyLoot(goblinBoss.x,goblinBoss.y,5,"nest");
        questStage=3;
        toast("Вождь повержен! В гнезде появился сундук");
        updateQuest();
      }
    }
  }
  for(const e of enemies) if(e.alive){
    if(insideHouse||insideCastle||insideNest) continue;
    const attackRadius=38+rangeBonus;
    if(Math.hypot(e.x-player.x,e.y-player.y)<attackRadius+e.r){
      e.health-=player.weaponDamage;
      e.hit=.22;
      e.hitFlash=.16;
      spawnDamageNumber(player.weaponDamage,e.x,e.y,"world");
      const dx=e.x-player.x,dy=e.y-player.y;
      const distance=Math.hypot(dx,dy)||1;
      const knockback=e.type==="goblin"?9:5;
      e.x+=dx/distance*knockback;
      e.y+=dy/distance*knockback;
      if(e.health<=0) defeat(e);
    }
  }
}

function defeat(e) {
  e.alive=false;
  dropEnemyLoot(e.x,e.y);
  xp+=e.type==="knight"?35:18;
  if(xp>=nextXp) levelUp();
  if(e.type==="goblin" && questStage===1) {
    goblinsKilled++;
    if(goblinsKilled>=14) {
      questStage=2;
      toast("Путь в замок-гнездо открыт");
    }
  }
  updateQuest();
}

function dropEnemyLoot(x,y,coinCount,area){
  const count=coinCount===undefined?1:coinCount;
  const dropArea=area||"world";
  for(let i=0;i<count;i++)spawnDrop("coin",x,y,dropArea);
  if(Math.random()<.2)spawnDrop("apple",x,y,dropArea);
}

function spawnDrop(type,x,y,area){
  const angle=Math.random()*Math.PI*2;
  const speed=45+Math.random()*65;
  drops.push({
    type,x,y,area:area||"world",
    vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,
    height:3+Math.random()*3,vz:48+Math.random()*22,pickupDelay:.45
  });
}

function updateDrops(dt){
  const inNest=Boolean(insideNest);
  for(let i=drops.length-1;i>=0;i--){
    const drop=drops[i];
    if(drop.area==="nest"&&!inNest)continue;
    if(drop.area==="world"&&(insideHouse||insideCastle||insideNest))continue;
    const min=drop.area==="nest"?28:12;
    const maxX=drop.area==="nest"?292:W-12;
    const maxY=drop.area==="nest"?540:H-12;
    drop.x+=drop.vx*dt;drop.y+=drop.vy*dt;
    drop.vx*=Math.exp(-5*dt);drop.vy*=Math.exp(-5*dt);
    if(drop.x<min||drop.x>maxX){drop.x=Math.max(min,Math.min(maxX,drop.x));drop.vx*=-.35;}
    if(drop.y<min||drop.y>maxY){drop.y=Math.max(min,Math.min(maxY,drop.y));drop.vy*=-.35;}
    drop.height+=drop.vz*dt;drop.vz-=180*dt;
    if(drop.height<0){
      drop.height=0;
      drop.vz=-drop.vz*.32;
      if(Math.abs(drop.vz)<12)drop.vz=0;
    }
    drop.pickupDelay=Math.max(0,drop.pickupDelay-dt);
    const playerX=drop.area==="nest"?nestPos.x:player.x;
    const playerY=drop.area==="nest"?nestPos.y:player.y;
    if(drop.pickupDelay===0&&Math.hypot(drop.x-playerX,drop.y-playerY)<24){
      if(drop.type==="coin"){player.coins++;toast("Монета подобрана");}
      else{player.apples++;toast("Яблоко подобрано");}
      drops.splice(i,1);
      updateHud();
    }
  }
}

function spawnDamageNumber(amount,x,y,area){
  damageNumbers.push({
    amount,x,y,area:area||"world",
    vx:(Math.random()-.5)*20,vy:-34,elapsed:0,duration:.75
  });
}

function spawnMissText(x,y,area){
  damageNumbers.push({
    label:"ПРОМАХ",kind:"miss",x,y,area:area||"world",
    vx:(Math.random()-.5)*20,vy:-34,elapsed:0,duration:.75
  });
}

function updateDamageNumbers(dt){
  for(let i=damageNumbers.length-1;i>=0;i--){
    const number=damageNumbers[i];
    number.elapsed+=dt;
    number.x+=number.vx*dt;
    number.y+=number.vy*dt;
    number.vy-=24*dt;
    if(number.elapsed>=number.duration)damageNumbers.splice(i,1);
  }
}

function levelUp() {
  xp-=nextXp; nextXp=Math.floor(nextXp*1.25); player.level++; skillPoints++;
  paused=true;
  document.getElementById("skillPoints").textContent=skillPoints;
  document.getElementById("upgrade").classList.remove("hidden");
  toast("Уровень "+player.level);
}

document.querySelectorAll(".upgrade-btn").forEach(b=>b.addEventListener("click",()=>{
  if(skillPoints<1)return;
  const stat=b.dataset.stat;
  if(stat==="strength"){player.strength+=5;}
  if(stat==="stamina"){player.maxStamina+=15;player.stamina=player.maxStamina;}
  if(stat==="health"){player.maxHealth+=20;player.health=player.maxHealth;}
  skillPoints--;
  document.getElementById("skillPoints").textContent=skillPoints;
  document.getElementById("strengthValue").textContent="Урон: "+player.strength;
  document.getElementById("staminaValue").textContent="Запас: "+player.maxStamina;
  document.getElementById("healthValue").textContent="Запас: "+player.maxHealth;
  if(skillPoints===0){document.getElementById("upgrade").classList.add("hidden");paused=false;}
}));

function startEnding(){
  const heroX=1540,heroY=930;
  endingScene={
    phase:"reunion",time:0,heroX,heroY,wifeX:heroX+100,wifeY:heroY+20,
    startWifeX:heroX+100,horse:{x:heroX-30,y:heroY,ridden:false},
    home:{x:55,y:700,w:235,h:190}
  };
  insideHouse=null;insideCastle=null;insideNest=null;
  player.x=heroX;player.y=heroY;player.dir=-1;player.dirY=0;
  player.horse=false;player.horseRef=null;player.moving=false;
  wifeNpc.x=endingScene.wifeX;wifeNpc.y=endingScene.wifeY;
  document.getElementById("hud").classList.add("hidden");
  document.getElementById("inventory").classList.add("hidden");
  document.getElementById("touchControls").classList.add("hidden");
  document.getElementById("interactHint").classList.add("hidden");
  document.getElementById("toast").classList.remove("show");
}

function updateEnding(dt){
  if(!endingScene||endingComplete)return;
  const scene=endingScene;
  scene.time+=dt;
  gameTime+=dt;
  wifeNpc.walk=Math.sin(gameTime*9);

  if(scene.phase==="reunion"){
    const progress=Math.min(1,scene.time/1.8);
    scene.wifeX=scene.startWifeX+(scene.heroX+22-scene.startWifeX)*progress;
    player.moving=progress<1;
    player.walk+=dt*8;
    if(progress>=1){
      scene.phase="mount";scene.time=0;
      player.moving=false;player.horse=true;
      scene.horse.ridden=true;
      player.horseRef=scene.horse;
    }
  }else if(scene.phase==="mount"){
    if(scene.time>=1.1){scene.phase="ride";scene.time=0;}
  }else if(scene.phase==="ride"){
    scene.heroX-=185*dt;
    scene.horse.x=scene.heroX;
    scene.horse.y=scene.heroY;
    scene.wifeX=scene.heroX+12;
    scene.wifeY=scene.heroY-14;
    player.x=scene.heroX;player.y=scene.heroY;player.walk+=dt*15;player.moving=true;
    if(scene.heroX<=300){
      scene.phase="walkHome";scene.time=0;
      scene.heroX=260;scene.heroY=930;scene.wifeX=278;scene.wifeY=940;
      scene.horse.x=scene.heroX+28;scene.horse.y=scene.heroY;
      scene.horse.ridden=false;
      player.horse=false;player.horseRef=null;player.moving=true;
      player.dir=-1;player.dirY=-1;
    }
  }else if(scene.phase==="walkHome"){
    const progress=Math.min(1,scene.time/2.2);
    scene.heroX=260+(168-260)*progress;
    scene.heroY=930+(870-930)*progress;
    scene.wifeX=278+(186-278)*progress;
    scene.wifeY=940+(875-940)*progress;
    player.x=scene.heroX;player.y=scene.heroY;
    player.walk+=dt*9;player.moving=progress<1;
    if(progress>=1){
      scene.phase="finish";scene.time=0;
      endingComplete=true;started=false;player.moving=false;
      document.getElementById("endingScreen").classList.remove("hidden");
    }
  }

  player.x=scene.heroX;player.y=scene.heroY;
  wifeNpc.x=scene.wifeX;wifeNpc.y=scene.wifeY;
  camera.x=Math.max(0,Math.min(W-canvas.width,scene.heroX-canvas.width*.48));
  camera.y=Math.max(0,Math.min(H-canvas.height,scene.heroY-canvas.height*.55));
}

function update(dt) {
  if(endingScene){updateEnding(dt);return;}
  if(!started || paused || dialog) return;
  gameTime+=dt;
  player.attack=Math.max(0,player.attack-dt);player.attackCd=Math.max(0,player.attackCd-dt);
  player.invulnerable=Math.max(0,player.invulnerable-dt);
  player.hitAnim=Math.max(0,player.hitAnim-dt);
  player.hitFlash=Math.max(0,player.hitFlash-dt);
  updateDamageNumbers(dt);

  let dx=(keys.d?1:0)-(keys.a?1:0)+touchMove.x;
  let dy=(keys.s?1:0)-(keys.w?1:0)+touchMove.y;
  player.moving=Boolean(dx||dy);
  if(dx||dy){ const l=Math.hypot(dx,dy);dx/=l;dy/=l;player.dir=dx||player.dir;player.dirY=dy||0;player.walk+=dt*10;
    if(player.dir<0) player.dir=-1;
    else if(player.dir>0) player.dir=1;
    let speed=player.speed*(player.horse?1.45:1);
    if(insideHouse){
      const nextX=Math.max(35,Math.min(285,interiorPos.x+dx*speed*.8*dt));
      const nextY=Math.max(65,Math.min(565,interiorPos.y+dy*speed*.8*dt));
      const inDoorway=nextX>=135&&nextX<=195;
      interiorPos.x=nextX;
      interiorPos.y=Math.min(nextY,inDoorway?565:520);
    }else if(insideNest){
      nestPos.x=Math.max(35,Math.min(285,nestPos.x+dx*speed*.8*dt));
      nestPos.y=Math.max(65,Math.min(565,nestPos.y+dy*speed*.8*dt));
    }else if(insideCastle){
      castlePos.x=Math.max(35,Math.min(285,castlePos.x+dx*speed*.8*dt));
      castlePos.y=Math.max(65,Math.min(565,castlePos.y+dy*speed*.8*dt));
    }else{
      player.x=Math.max(18,Math.min(W-18,player.x+dx*speed*dt));
      player.y=Math.max(18,Math.min(H-18,player.y+dy*speed*dt));
      if(player.horse&&player.horseRef){
        player.horseRef.x=player.x;
        player.horseRef.y=player.y;
      }
    }
  } else if(player.stamina<player.maxStamina) player.stamina+=18*dt;
  if(keys[" "])attack();
  updateDrops(dt);

  for(const npc of npcs){
    npc.phase=(npc.phase||0)+dt;
    npc.walk=Math.sin(npc.phase*(npc.id==="wife"?0.8:1.1));
    if(npc.id!=="prince"&&npc.id!=="wife"){
      if(npc.baseX===undefined){npc.baseX=npc.x;npc.baseY=npc.y;}
      npc.x=npc.baseX+Math.sin(npc.phase*.35)*18;
      npc.y=npc.baseY+Math.cos(npc.phase*.28)*10;
    }
  }

  updateInteractHint();

  if(insideNest&&goblinBoss.alive){
    goblinBoss.hit=Math.max(0,goblinBoss.hit-dt);
    goblinBoss.hitFlash=Math.max(0,goblinBoss.hitFlash-dt);
    goblinBoss.attackAnim=Math.max(0,goblinBoss.attackAnim-dt);
    goblinBoss.phase+=dt;
    const dx=goblinBoss.x-nestPos.x;
    const dy=goblinBoss.y-nestPos.y;
    const dist=Math.hypot(dx,dy);
    if(dist>90){
      goblinBoss.x-=dx/dist*42*dt;
      goblinBoss.y-=dy/dist*42*dt;
    }
    goblinBoss.attackCd=Math.max(0,goblinBoss.attackCd-dt);
    if(dist<75&&goblinBoss.attackCd<=0&&player.invulnerable<=0){
      const missed=Math.random()<.25;
      goblinBoss.attackCd=1.2;
      goblinBoss.attackAnim=.38;
      if(missed){
        spawnMissText(nestPos.x,nestPos.y,"nest");
      }else{
        let damage=goblinBoss.damage;
        if(player.armor>0){
          damage=Math.max(3,Math.ceil(damage*.35));
          player.armor=Math.max(0,player.armor-20);
        }
        player.health-=damage;
        animatePlayerHit(goblinBoss.x,goblinBoss.y,nestPos.x,nestPos.y);
        player.invulnerable=.8;
        if(player.health<=0){
          openDeathMenu();
          return;
        }
      }
    }
  }

  for(const e of enemies) if(e.alive){
    if(insideHouse||insideCastle||insideNest) continue;
    e.hit=Math.max(0,e.hit-dt);
    e.hitFlash=Math.max(0,e.hitFlash-dt);
    e.attackAnim=Math.max(0,e.attackAnim-dt);
    e.attackCd=Math.max(0,e.attackCd-dt);
    e.walkPhase+=dt*5;
    const dist=Math.hypot(player.x-e.x,player.y-e.y);
    if(dist<290){
      const a=Math.atan2(player.y-e.y,player.x-e.x);
      e.facingX=Math.cos(a);
      e.facingY=Math.sin(a);
      if(dist>e.r+24){
        e.x+=Math.cos(a)*e.speed*dt;e.y+=Math.sin(a)*e.speed*dt;
      }
      if(dist<e.r+24&&e.attackCd<=0&&player.invulnerable<=0){
        e.attackAnim=.32;
        e.attackCd=.82;
        let damage=e.damage;
        if(player.armor>0){
          damage=Math.max(2,Math.ceil(damage*.35));
          player.armor=Math.max(0,player.armor-12);
        }
        player.health-=damage;
        animatePlayerHit(e.x,e.y,player.x,player.y);
        player.invulnerable=.75;
        if(player.health<=0){
          openDeathMenu();
          return;
        }
      }
    } else {
      e.angle+=dt*.25;e.x=e.homeX+Math.cos(e.angle)*18;e.y=e.homeY+Math.sin(e.angle)*12;
    }
  }

  camera.x+=((player.x-innerWidth/2)-camera.x)*.12;
  camera.y+=((player.y-innerHeight/2)-camera.y)*.12;
  camera.x=Math.max(0,Math.min(W-innerWidth,camera.x));camera.y=Math.max(0,Math.min(H-innerHeight,camera.y));
  updateHud();
}

function updateInteractHint(){
  const hint=document.getElementById("interactHint");
  let label=null;
  if(insideNest){
    if(Math.hypot(nestPos.x-nestChest.x,nestPos.y-nestChest.y)<65){
      label=goblinBoss.alive?"одолеть вождя":wifeRescued?"сундук пуст":"открыть сундук и спасти Елену";
    }else if(nestPos.y>510)label="выйти из гнезда";
  } else if(insideCastle){
    if(Math.hypot(castlePos.x-160,castlePos.y-150)<90){
      label="поговорить с князем";
    }else if(castlePos.y>510){
      label="выйти из замка";
    }
  } else if(insideHouse){
    const loot=randomHouseLoot(insideHouse);
    let lootNear=false;
    for(const item of loot){
      if(!item.taken&&Math.hypot(item.x-interiorPos.x,item.y-interiorPos.y)<42){
        lootNear=true;
        label=item.type==="coin"?"поднять монеты":item.type==="apple"?"поднять яблоко":"надеть найденную броню";
        break;
      }
    }
    if(!lootNear&&interiorPos.y>=510&&interiorPos.x>=135&&interiorPos.x<=195) label="выйти из дома";
  } else {
    for(const horse of horses){
      if(!player.horse && !horse.ridden && Math.hypot(horse.x-player.x,horse.y-player.y)<28){
        label="сесть на лошадь";
        break;
      }
    }
    if(player.horse){
      label="слезть с лошади";
    }
    if(label){
      hint.innerHTML="<kbd>E</kbd>"+label;
      hint.classList.remove("hidden");
      return;
    }
    for(const house of structures){
      if(house.type!=="house")continue;
      const dx=house.x+house.w*.43-player.x;
      const dy=house.y+house.h-player.y;
      if(Math.hypot(dx,dy)<65){label="войти в дом";break;}
    }
    if(!label){
      for(const castle of structures){
        if(castle.type!=="castle")continue;
        const dx=castle.x+castle.w/2-player.x;
        const dy=castle.y+castle.h-player.y;
        if(Math.hypot(dx,dy)<75){label=castle.x>1400?"войти в замок-гнездо":"войти в замок";break;}
      }
    }
    if(!label){
      for(const npc of npcs){
        if(Math.hypot(npc.x-player.x,npc.y-player.y)<70){
          label="поговорить с "+npc.name;
          break;
        }
      }
    }
  }
  if(label){
    hint.innerHTML="<kbd>E</kbd>"+label;
    hint.classList.remove("hidden");
  }else{
    hint.classList.add("hidden");
  }
}

function updateHud(){
  document.getElementById("level").textContent="Ур. "+player.level;
  document.getElementById("healthFill").style.width=(player.health/player.maxHealth*100)+"%";
  document.getElementById("staminaFill").style.width=(player.stamina/player.maxStamina*100)+"%";
  document.getElementById("healthText").textContent=Math.ceil(player.health)+" / "+player.maxHealth;
  document.getElementById("staminaText").textContent=Math.ceil(player.stamina)+" / "+player.maxStamina;
  document.getElementById("coinText").textContent=player.coins;
  document.getElementById("appleText").textContent=player.apples;
  document.getElementById("potionText").textContent=player.potions;
  document.getElementById("shopCoins").textContent=player.coins;
  document.getElementById("armorText").textContent=player.armor>0?player.armor+" / "+player.maxArmor:"Нет";
  document.getElementById("armorFill").style.width=(player.armor/player.maxArmor*100)+"%";
  document.getElementById("weaponText").textContent=player.weapon+" "+player.weaponDamage;
}

function worldToScreen(x,y){return{x:x-camera.x,y:y-camera.y};}

function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),w,h);}
function circle(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(Math.round(x),Math.round(y),r,0,Math.PI*2);ctx.fill();}

function drawDamageNumber(number){
  const opacity=1-number.elapsed/number.duration;
  const scale=1+Math.max(0,.22-number.elapsed)*.8;
  const label=number.label||"-"+number.amount;
  ctx.save();
  ctx.globalAlpha=Math.max(0,opacity);
  ctx.translate(number.x,number.y);
  ctx.scale(scale,scale);
  ctx.font="bold 15px 'Roboto Condensed',sans-serif";
  ctx.textAlign="center";ctx.textBaseline="middle";
  ctx.lineWidth=3;
  ctx.strokeStyle="#2b1711";ctx.strokeText(label,0,0);
  ctx.fillStyle=number.kind==="miss"?"#e8e5d6":number.area==="nest"?"#ffb3a5":"#fff0a5";
  ctx.fillText(label,0,0);
  ctx.restore();
}

function drawDrop(drop){
  const y=drop.y-drop.height;
  ctx.fillStyle="rgba(20,22,16,.35)";
  ctx.beginPath();ctx.ellipse(drop.x,drop.y+3,7,3,0,0,Math.PI*2);ctx.fill();
  if(drop.type==="coin"){
    circle(drop.x,y,7,"#a8782d");
    circle(drop.x,y-1,5,"#e4bc4e");
    rect(drop.x-1,y-4,2,7,"#f7e08b");
    rect(drop.x+2,y-2,2,4,"#bf8e35");
  }else{
    circle(drop.x,y,7,"#a7372f");
    circle(drop.x-2,y-2,3,"#d75b45");
    rect(drop.x,y-10,2,5,"#59442b");
    rect(drop.x+2,y-9,5,3,"#628147");
  }
}

function drawInterior(){
  ctx.save();
  const scale=Math.max(1,canvas.height/650);
  const originX=canvas.width/2-160*scale;
  const originY=canvas.height/2-300*scale;
  ctx.translate(originX,originY);
  ctx.scale(scale,scale);
  rect(0,0,320,600,"#3b3024");
  rect(18,18,284,564,"#a98e64");
  rect(18,18,284,34,"#5e4a35");
  rect(18,548,284,34,"#5e4a35");
  rect(36,70,95,52,"#9d8158");
  rect(43,77,81,38,"#6f4d34");
  rect(205,78,78,18,"#5b4430");
  rect(215,96,8,70,"#75563b");
  rect(259,96,8,70,"#75563b");
  rect(70,220,180,95,"#6d5a42");
  rect(82,232,156,70,"#8d754e");
  rect(95,245,130,10,"#b69a69");
  rect(230,390,58,26,"#684a31");
  circle(245,410,22,"#4f3828");
  rect(268,410,12,50,"#4f3828");
  rect(18,525,284,57,"#594936");
  rect(144,525,48,57,"#33261d");
  rect(150,531,36,51,"#201713");
  ctx.restore();

  if(insideHouse){
    for(const item of randomHouseLoot(insideHouse)){
      if(item.taken)continue;
      const x=originX+item.x*scale,y=originY+item.y*scale;
      if(item.type==="coin"){circle(x,y,8,"#d2ad57");rect(x-1,y-10,2,20,"#f3d477");}
      if(item.type==="apple"){circle(x,y,8,"#a93d34");rect(x,y-10,3,5,"#4e6f3b");}
      if(item.type==="armor"){rect(x-10,y-8,20,16,"#7e91a9");rect(x-7,y-11,14,5,"#bcc6d1");}
    }
  }

  ctx.save();
  ctx.translate(originX+interiorPos.x*scale,originY+interiorPos.y*scale);
  ctx.scale(scale,scale);
  drawPlayerAt(0,0);
  ctx.restore();
}

function drawCastleInterior(){
  ctx.save();
  const scale=Math.max(1,canvas.height/650);
  const originX=canvas.width/2-160*scale;
  const originY=canvas.height/2-300*scale;
  ctx.translate(originX,originY);
  ctx.scale(scale,scale);

  rect(0,0,320,600,"#383a33");
  rect(18,18,284,564,"#777868");
  rect(18,18,284,46,"#55594f");
  rect(18,536,284,46,"#55594f");
  rect(130,70,60,100,"#5d4433");
  rect(145,82,30,88,"#8b744e");
  rect(40,42,25,25,"#aaa98d");
  rect(255,42,25,25,"#aaa98d");
  rect(105,155,110,18,"#8e6d43");
  rect(112,173,96,14,"#5d4630");
  rect(120,187,80,12,"#3f3427");

  rect(148,150,24,36,"#7e3140");
  circle(160,144,9,"#bca17e");
  rect(143,145,34,5,"#c3a64a");
  circle(157,143,1,"#2b2520");
  circle(163,143,1,"#2b2520");

  rect(144,525,48,57,"#282a26");
  rect(150,531,36,51,"#171916");
  ctx.restore();

  ctx.save();
  ctx.translate(originX+castlePos.x*scale,originY+castlePos.y*scale);
  ctx.scale(scale,scale);
  drawPlayerAt(0,0);
  ctx.restore();
}

function drawNestInterior(){
  ctx.save();
  const scale=Math.max(1,canvas.height/650);
  const originX=canvas.width/2-160*scale;
  const originY=canvas.height/2-300*scale;
  ctx.translate(originX,originY);
  ctx.scale(scale,scale);

  rect(0,0,320,600,"#26291f");
  rect(18,18,284,564,"#4f5a43");
  rect(18,18,284,38,"#34402f");
  rect(18,548,284,34,"#34402f");
  for(let i=0;i<30;i++){
    const x=(i*73)%284+18,y=(i*47)%500+50;
    circle(x,y,3+(i%3),i%2?"#596c47":"#3f4a36");
  }
  rect(44,76,15,34,"#5b4630");
  rect(261,76,15,34,"#5b4630");
  circle(51,72,8,gameTime%1>.5?"#f0a74e":"#d9823c");
  circle(269,72,8,gameTime%1>.5?"#f0a74e":"#d9823c");
  rect(82,70,156,12,"#70482f");
  rect(95,82,130,14,"#5e3928");
  rect(107,96,106,9,"#382d23");
  rect(144,525,48,57,"#1d2119");
  rect(150,531,36,51,"#12150f");
  ctx.restore();

  drawGoblinChest(originX,originY,scale);

  if(goblinBoss.alive){
    ctx.save();
    ctx.translate(originX+goblinBoss.x*scale,originY+goblinBoss.y*scale);
    ctx.scale(scale,scale);
    const bodyColor=goblinBoss.hitFlash>0?"#b65b4d":"#60733e";
    const swing=goblinBoss.attackAnim>0;
    const swingProgress=1-goblinBoss.attackAnim/.38;
    ctx.fillStyle="#171b13";ctx.beginPath();ctx.ellipse(0,20,29,8,0,0,Math.PI*2);ctx.fill();
    rect(-25,-15,50,42,bodyColor);
    rect(-20,-8,40,25,"#515744");
    rect(-18,10,36,8,"#87633c");
    rect(-6,11,12,8,"#d4ad57");
    rect(-22,-29,44,28,bodyColor);
    circle(0,-32,19,bodyColor);
    ctx.fillStyle="#718843";ctx.beginPath();ctx.moveTo(-14,-44);ctx.lineTo(-26,-58);ctx.lineTo(-8,-49);ctx.fill();
    ctx.beginPath();ctx.moveTo(14,-44);ctx.lineTo(26,-58);ctx.lineTo(8,-49);ctx.fill();
    rect(-12,-37,9,7,"#f2df9e");rect(4,-37,9,7,"#f2df9e");
    rect(-9,-36,4,6,"#241c16");rect(7,-36,4,6,"#241c16");
    rect(-4,-30,8,7,"#4c5c37");
    rect(-8,-23,16,5,"#2b211b");
    rect(-7,-22,4,5,"#efe3c1");rect(3,-22,4,5,"#efe3c1");
    ctx.save();
    ctx.translate(22,-6);
    ctx.rotate(swing?-.8+swingProgress*1.6:Math.sin(goblinBoss.phase*3)*.06);
    rect(0,-5,27,10,"#708044");
    rect(21,-10,8,25,"#70472d");
    rect(19,-15,13,14,"#9b7952");
    rect(18,8,14,9,"#9b7952");
    ctx.restore();
    if(swing){
      ctx.strokeStyle="rgba(220,154,82,.75)";ctx.lineWidth=4;
      ctx.beginPath();ctx.arc(4,3,44,-.45,1.05);ctx.stroke();
    }
    if(goblinBoss.hitFlash>0){
      ctx.fillStyle="rgba(232,45,37,"+Math.min(.62,goblinBoss.hitFlash*3.5)+")";
      ctx.fillRect(-27,-53,54,83);
    }
    rect(-20,-48,40,7,"#300");
    rect(-20,-48,40*(goblinBoss.health/goblinBoss.maxHealth),7,"#9f3f32");
    ctx.restore();
  }

  ctx.save();
  ctx.translate(originX,originY);
  ctx.scale(scale,scale);
  for(const drop of drops)if(drop.area==="nest")drawDrop(drop);
  for(const number of damageNumbers)if(number.area==="nest")drawDamageNumber(number);
  ctx.restore();

  ctx.save();
  ctx.translate(originX+nestPos.x*scale,originY+nestPos.y*scale);
  ctx.scale(scale,scale);
  drawPlayerAt(0,0);
  ctx.restore();
}

function drawGoblinChest(originX,originY,scale){
  const x=originX+nestChest.x*scale,y=originY+nestChest.y*scale;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(scale,scale);
  ctx.fillStyle="#171b13";ctx.beginPath();ctx.ellipse(0,13,34,10,0,0,Math.PI*2);ctx.fill();
  if(chestOpened){
    rect(-28,-12,56,22,"#76502c");
    rect(-23,-9,46,15,"#d1a84c");
    rect(-22,-7,44,11,"#efcc69");
    rect(-30,-18,60,8,"#714b2d");
    rect(-27,-35,54,9,"#76502c");
    rect(-25,-33,50,5,"#d0a64c");
    if(!wifeRescued){
      circle(0,-2,7,"#d8b69a");
      rect(-7,4,14,7,"#9a7545");
      rect(-9,-9,18,4,"#ded0a3");
      circle(-2,-3,1,"#30241c");circle(2,-3,1,"#30241c");
    }
  }else{
    rect(-30,-12,60,25,"#654428");
    rect(-27,-9,54,19,"#956638");
    rect(-29,-18,58,11,"#704b2d");
    rect(-26,-16,52,7,"#ad7e45");
    rect(-5,-12,10,21,"#d0a84c");
    rect(-3,-7,6,7,goblinBoss.alive?"#36291a":"#f0d071");
    if(goblinBoss.alive){
      rect(-33,-17,66,4,"#665c42");
    }
  }
  ctx.restore();
}

function drawEndingScene(){
  const scene=endingScene;
  ctx.save();
  ctx.translate(-camera.x,-camera.y);
  rect(0,0,W,H,"#788451");

  rect(310,180,510,590,"#879258");
  rect(930,180,520,590,"#8d985b");
  rect(1500,170,290,600,"#829153");
  for(let y=210;y<750;y+=28){
    for(let x=330;x<805;x+=34)rect(x+((y/28)%2)*8,y,19,3,"#a6a967");
    for(let x=950;x<1430;x+=36)rect(x+((y/28)%2)*7,y,21,3,"#a6a967");
    for(let x=1520;x<1770;x+=34)rect(x+((y/28)%2)*5,y,18,3,"#a6a967");
  }
  rect(0,885,W,100,"#b09f76");
  rect(0,894,W,6,"#c0b38b");
  rect(0,973,W,6,"#8b805f");
  for(let i=0;i<90;i++){
    const x=(i*83)%W;
    rect(x,911+(i%4)*14,9+(i%3)*3,3,"#988a68");
    if(i%2===0)rect(x+5,905+(i%4)*14,2,2,"#d1c194");
  }

  for(let x=340;x<W;x+=175)drawTree(x,820+(x%3)*8);
  for(let x=370;x<W;x+=220)drawTree(x,1050);

  for(let x=300;x<610;x+=28){
    rect(x,852,4,36,"#705136");
    rect(x,851,9,4,"#9c8156");
  }
  rect(300,860,320,4,"#8f714c");
  rect(300,877,320,4,"#8f714c");
  drawHouse(scene.home.x,scene.home.y,scene.home.w,scene.home.h,2);
  rect(36,898,5,45,"#5a422e");rect(286,898,5,45,"#5a422e");
  circle(52,895,5,"#d6b86a");circle(275,896,5,"#d6b86a");

  if(scene.phase==="reunion"||scene.phase==="mount"){
    drawHorse(scene.horse.x,scene.horse.y,false);
    drawPlayerAt(scene.heroX,scene.heroY);
    drawNpc(wifeNpc);
  }else if(scene.phase==="ride"){
    drawHorse(scene.horse.x,scene.horse.y,true);
    drawPlayerAt(scene.heroX,scene.heroY-14);
    drawNpc({id:"wife",kind:"wife",x:scene.heroX+15,y:scene.heroY-23,walk:0});
  }else if(scene.phase==="walkHome"){
    drawHorse(scene.horse.x,scene.horse.y,false);
    drawPlayerAt(scene.heroX,scene.heroY);
    drawNpc(wifeNpc);
  }

  if(endingComplete){
    rect(186,921,154,35,"#68472c");
    rect(190,925,146,27,"#ba9b5b");
    ctx.fillStyle="#30271c";
    ctx.font="bold 10px 'Roboto Condensed',sans-serif";
    ctx.textAlign="center";
    ctx.fillText("ВАША СЕМЬЯ СПАСЕНА",263,942);
    ctx.textAlign="start";
  }
  ctx.restore();
}

function draw(){
  if(endingScene){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    drawEndingScene();
    return;
  }
  if(insideNest){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    drawNestInterior();
    drawMinimap();
    return;
  }
  if(insideCastle){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    drawCastleInterior();
    drawMinimap();
    return;
  }
  if(insideHouse){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    drawInterior();
    drawMinimap();
    return;
  }
  ctx.save();ctx.translate(-camera.x,-camera.y);
  rect(0,0,W,H,"#66734a");

  ctx.fillStyle="#7b8657";
  for(let y=0;y<H;y+=80)for(let x=(y/80%2)*40;x<W;x+=80){
    rect(x,y,78,78,"#718050");
  }
  // swamp
  rect(0,650,720,550,"#4f6548");
  rect(1030,650,770,550,"#596b45");
  for(let i=0;i<130;i++){
    const x=(i*137)%720,y=650+(i*83)%530;
    circle(x,y,3+(i%4),"#384b38");rect(x-1,y+2,2,7,"#314033");
  }
  // fields and paths
  rect(620,380,520,250,"#6f7650");
  for(let x=640;x<1120;x+=32){
    rect(x,400,13,210,"#8e9857");
    rect(x+6,400,3,210,"#6f7944");
  }
  ctx.fillStyle="#a69b70";
  ctx.fillRect(0,700,W,48);ctx.fillRect(720,0,50,H);ctx.fillRect(775,760,700,42);
  for(let i=0;i<55;i++){
    const x=(i*89)%W;
    rect(x,708+(i%3)*12,8+(i%4)*2,3,"#8e8767");
    rect(x+3,704+(i%3)*12,2,2,"#b6aa80");
  }

  // vegetation
  for(let i=0;i<170;i++){
    const x=(i*239)%W,y=(i*173)%H;
    if(x>700&&x<1120&&y>350&&y<650)continue;
    if(i%5===0)drawTree(x,y);
    else if(i%3===0){rect(x,y,3,12,"#3f6338");circle(x,y,5,"#587b45");}
  }

  drawStructures();
  for(const drop of drops)if(drop.area==="world")drawDrop(drop);
  for(const h of horses) if(!h.ridden) drawHorse(h.x,h.y);
  for(const n of npcs) drawNpc(n);
  for(const e of enemies) if(e.alive) drawEnemy(e);
  drawPlayer();
  for(const number of damageNumbers)if(number.area==="world")drawDamageNumber(number);
  ctx.restore();
  drawMinimap();
}

function drawTree(x,y){
  rect(x-5,y+7,10,20,"#5a4430");
  rect(x-2,y+12,2,12,"#80613e");
  circle(x,y,17,"#315337");circle(x-10,y-5,11,"#3d6540");circle(x+9,y-7,12,"#2e4d33");
  circle(x-5,y-7,5,"#587744");circle(x+8,y-12,5,"#4c7040");
  rect(x-16,y-2,4,3,"#476c3d");rect(x+11,y-1,4,3,"#476c3d");
}

function drawStructures(){
  for(const s of structures){
    if(s.type==="house"){drawHouse(s.x,s.y,s.w,s.h,s.style)}
    if(s.type==="well"){rect(s.x-25,s.y-20,50,40,"#9a9275");circle(s.x,s.y-7,15,"#4b5549");rect(s.x-30,s.y-28,60,8,"#65553c")}
    if(s.type==="castle"){drawCastle(s.x,s.y,s.w,s.h)}
    if(s.type==="cave"){rect(s.x,s.y,s.w,s.h,"#3e4437");circle(s.x+s.w/2,s.y+s.h*.7,52,"#171a16");rect(s.x+s.w/2-48,s.y+s.h*.7-10,96,55,"#11140f")}
  }
}

function drawHouse(x,y,w,h,style){
  const styles=[
    {wall:"#ad9972",roof:"#5b4533",detail:"#795b3e",trim:"#988363",door:"#4c3929",window:"#6a8c91"},
    {wall:"#929587",roof:"#464b46",detail:"#686f68",trim:"#6c7167",door:"#393a34",window:"#9aada2"},
    {wall:"#d1b987",roof:"#8b3e32",detail:"#b35a45",trim:"#72513a",door:"#523529",window:"#81a6a4"}
  ];
  const design=styles[Number.isInteger(style)?((style%styles.length)+styles.length)%styles.length:0];
  rect(x-8,y+h-8,w+16,20,"#8b8063");
  if(style===2){
    rect(x+w*.72,y-38,13,31,"#73533d");
    rect(x+w*.72-3,y-39,19,5,"#4d4235");
  }
  ctx.fillStyle=design.roof;ctx.beginPath();ctx.moveTo(x-12,y+15);ctx.lineTo(x+w/2,y-25);ctx.lineTo(x+w+12,y+15);ctx.closePath();ctx.fill();
  for(let row=0;row<3;row++){
    const inset=18+row*11,yy=y-7+row*8;
    rect(x+inset,yy,Math.max(20,w-2*inset),3,design.detail);
    if(style===2){
      for(let tile=x+inset+14;tile<x+w-inset;tile+=22)rect(tile,yy,2,6,design.roof);
    }
  }
  rect(x+w-37,y-15,12,24,"#78644b");rect(x+w-35,y-13,8,19,"#9c8562");
  rect(x,y+10,w,h-10,design.wall);
  if(style===0){
    for(let yy=y+22;yy<y+h-6;yy+=14)rect(x+5,yy,w-10,1,design.trim);
  }else if(style===1){
    for(let row=0;row<Math.floor((h-24)/17);row++){
      const yy=y+23+row*17,offset=row%2?12:0;
      for(let xx=x+8+offset;xx<x+w-10;xx+=31)rect(xx,yy,21,2,design.trim);
    }
  }else{
    rect(x+8,y+18,5,h-27,design.trim);rect(x+w-13,y+18,5,h-27,design.trim);
    rect(x+8,y+31,w-16,4,design.trim);rect(x+8,y+h-20,w-16,4,design.trim);
  }
  const doorX=x+w*.43;
  rect(doorX,y+h*.45,26,h*.55,design.door);
  rect(doorX+4,y+h*.49,18,h*.43,"#392a20");
  rect(doorX+19,y+h*.72,3,3,"#c8a556");
  for(const windowX of [x+20,x+w-44]){
    rect(windowX-3,y+35,30,27,design.trim);
    rect(windowX,y+38,24,21,design.window);
    rect(windowX+11,y+38,2,21,"#c0ad7b");
    rect(windowX,y+47,24,2,"#c0ad7b");
  }
}

function drawCastle(x,y,w,h){
  rect(x,y,w,h,"#777968");rect(x-18,y-35,52,70,"#686d60");rect(x+w-34,y-35,52,70,"#686d60");
  ctx.fillStyle="#565b51";ctx.beginPath();ctx.moveTo(x-18,y-35);ctx.lineTo(x+8,y-65);ctx.lineTo(x+34,y-35);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(x+w-34,y-35);ctx.lineTo(x+w-8,y-65);ctx.lineTo(x+w+18,y-35);ctx.closePath();ctx.fill();
  rect(x+w/2-35,y+h-75,70,75,"#34362f");rect(x+w/2-28,y+h-68,56,68,"#20231f");
  rect(x+30,y+55,28,40,"#454a40");rect(x+w-58,y+55,28,40,"#454a40");
  for(let row=0;row<Math.floor(h/24);row++){
    for(let col=0;col<Math.floor(w/35);col++){
      const bx=x+10+col*35+(row%2)*12,by=y+15+row*24;
      rect(bx,by,19,2,"#929384");
    }
  }
  rect(x+w/2,y-65,3,28,"#4b3828");
  ctx.fillStyle="#9f3d37";ctx.beginPath();ctx.moveTo(x+w/2+3,y-64);ctx.lineTo(x+w/2+25,y-58);ctx.lineTo(x+w/2+3,y-50);ctx.closePath();ctx.fill();
}

function drawPlayerAt(x,y){
  const hitProgress=player.hitAnim>0?1-player.hitAnim/.28:0;
  const recoil=player.hitAnim>0?Math.sin(hitProgress*Math.PI)*5:0;
  x+=player.hitDirX*recoil;
  y+=player.hitDirY*recoil;
  const bob=player.moving?Math.round(Math.sin(player.walk)*2):0;
  const stride=player.moving?Math.sin(player.walk)*3:0;
  const armorColor=player.armor>0?"#8295aa":"#858f91";
  ctx.fillStyle="rgba(22,25,17,.4)";
  ctx.beginPath();ctx.ellipse(x,y+17,15,5,0,0,Math.PI*2);ctx.fill();

  rect(x-7,y+5+bob+stride,6,10,"#363a3a");
  rect(x+1,y+5+bob-stride,6,10,"#363a3a");
  rect(x-8,y+13+bob+stride,8,4,"#252724");
  rect(x+1,y+13+bob-stride,8,4,"#252724");

  rect(x-10,y-13+bob,20,21,armorColor);
  rect(x-7,y-10+bob,14,14,player.armor>0?"#687e97":"#697477");
  rect(x-8,y-12+bob,16,3,"#c0c6be");
  rect(x-9,y+3+bob,18,4,"#5a4430");
  rect(x-3,y+3+bob,6,5,"#d3b15c");
  rect(x-12,y-11+bob,4,10,"#9da7a6");
  rect(x+8,y-11+bob,4,10,"#9da7a6");
  rect(x-12,y-2+bob,5,8,"#626d70");
  rect(x+7,y-2+bob,5,8,"#626d70");
  rect(x-14,y+4+bob,6,5,"#4c565a");

  const facing=Math.atan2(player.dirY,player.dir||1);
  const swing=player.attack>0;
  const swingProgress=swing?1-player.attack/.22:0;
  const recoilSwing=player.hitAnim>0?Math.sin(hitProgress*Math.PI)*.85:0;
  ctx.save();
  ctx.translate(x+5,y-5+bob);
  ctx.rotate(facing+(swing?-.95+swingProgress*1.9:.48-recoilSwing));
  rect(-2,-3,8,6,"#bca17e");
  rect(4,-2,4,4,"#34302b");
  rect(7,-7,3,14,"#d0a84c");
  rect(10,-2,19,4,"#c6d0d0");
  rect(12,-1,15,1,"#eef1df");
  ctx.fillStyle="#e1e6d8";
  ctx.beginPath();ctx.moveTo(29,-2);ctx.lineTo(35,0);ctx.lineTo(29,2);ctx.closePath();ctx.fill();
  ctx.restore();

  rect(x-8,y-31+bob,16,14,"#b99070");
  rect(x-10,y-34+bob,20,6,"#707d82");
  rect(x-8,y-28+bob,16,3,"#59666a");
  rect(x-7,y-26+bob,5,4,"#eee3c5");
  rect(x+2,y-26+bob,5,4,"#eee3c5");
  rect(x-5,y-25+bob,3,3,"#28211c");
  rect(x+3,y-25+bob,3,3,"#28211c");
  rect(x-1,y-22+bob,3,4,"#936e56");
  rect(x-4,y-19+bob,8,2,"#57372d");
  rect(x-12,y-29+bob,4,11,"#818d90");
  rect(x+8,y-29+bob,4,11,"#818d90");
  rect(x-4,y-37+bob,8,3,"#a94b3c");
  if(player.hitFlash>0){
    ctx.save();
    ctx.fillStyle="rgba(232,45,37,"+Math.min(.38,player.hitFlash*1.6)+")";
    ctx.fillRect(x-13,y-31+bob,26,49);
    ctx.strokeStyle="rgba(255,203,160,.8)";
    ctx.lineWidth=2;
    ctx.strokeRect(x-14,y-32+bob,28,51);
    ctx.restore();
  }
}

function drawPlayer(){
  const p=player;
  if(p.invulnerable>0&&Math.floor(p.invulnerable*10)%2)return;
  if(p.attack>0){
    ctx.save();
    ctx.strokeStyle="rgba(226,215,171,.58)";
    ctx.lineWidth=5;
    ctx.beginPath();
    ctx.arc(p.x,p.y,38+attackRangeBonus(),0,Math.PI*2);
    ctx.stroke();
    ctx.restore();
  }
  if(p.horse)drawHorse(p.x,p.y,p.moving);
  drawPlayerAt(p.x,p.y);
}

function drawNpc(n){
  const bob=Math.round((n.walk||0)*1.5);
  const x=n.x,y=n.y;
  ctx.fillStyle="rgba(22,25,17,.4)";
  ctx.beginPath();ctx.ellipse(x,y+15,13,5,0,0,Math.PI*2);ctx.fill();
  if(n.kind==="prince"){
    rect(x-12,y-14+bob,24,25,"#542a36");
    rect(x-9,y-13+bob,18,22,"#8a3545");
    rect(x-14,y-12+bob,5,14,"#6b2938");
    rect(x+9,y-12+bob,5,14,"#6b2938");
    rect(x-15,y-1+bob,5,5,"#c99a75");rect(x+10,y-1+bob,5,5,"#c99a75");
    rect(x-7,y-11+bob,14,17,"#d4c49a");
    rect(x-2,y-10+bob,4,13,"#8a3545");
    rect(x-10,y+5+bob,20,4,"#493026");
    rect(x-2,y+5+bob,5,5,"#d1ad56");
    rect(x-7,y+11+bob,6,6,"#544139");rect(x+1,y+11+bob,6,6,"#544139");
    rect(x-9,y+16+bob,9,3,"#342820");rect(x+1,y+16+bob,9,3,"#342820");
    rect(x-9,y-34+bob,18,16,"#684332");
    rect(x-7,y-33+bob,14,14,"#d4ab83");
    rect(x-9,y-37+bob,18,6,"#513326");
    rect(x-10,y-33+bob,4,10,"#513326");rect(x+6,y-33+bob,4,10,"#513326");
    rect(x-6,y-28+bob,4,3,"#eee1c1");rect(x+2,y-28+bob,4,3,"#eee1c1");
    rect(x-5,y-28+bob,2,2,"#29221d");rect(x+3,y-28+bob,2,2,"#29221d");
    rect(x-1,y-26+bob,3,4,"#a77b5d");
    rect(x-4,y-22+bob,8,2,"#513326");
    rect(x-6,y-24+bob,5,3,"#684332");rect(x+1,y-24+bob,5,3,"#684332");
    rect(x-11,y-39+bob,22,4,"#c3a64a");
    rect(x-9,y-44+bob,5,6,"#c3a64a");rect(x-2,y-46+bob,5,8,"#d6b958");rect(x+5,y-44+bob,5,6,"#c3a64a");
    rect(x-1,y-43+bob,3,3,"#9f3d37");
    return;
  }
  if(n.kind==="wife"){
    rect(x-12,y-29+bob,24,31,"#65402b");
    rect(x-15,y-18+bob,7,23,"#704a30");rect(x+8,y-18+bob,7,23,"#704a30");
    rect(x-12,y-8+bob,24,24,"#51364f");
    rect(x-10,y-8+bob,20,20,"#8e4963");
    rect(x-14,y+1+bob,28,12,"#71405a");
    rect(x-16,y+10+bob,32,7,"#54364d");
    rect(x-7,y-12+bob,14,17,"#ad5c70");
    rect(x-11,y-9+bob,5,12,"#a44f68");rect(x+6,y-9+bob,5,12,"#a44f68");
    rect(x-13,y-1+bob,5,5,"#d8b69a");rect(x+8,y-1+bob,5,5,"#d8b69a");
    rect(x-8,y+3+bob,16,3,"#d4b366");
    rect(x-2,y+3+bob,4,4,"#f0d47a");
    rect(x-10,y+15+bob,8,4,"#372c2b");rect(x+2,y+15+bob,8,4,"#372c2b");
    rect(x-8,y-35+bob,16,16,"#d8b69a");
    rect(x-10,y-37+bob,20,8,"#70452d");
    rect(x-10,y-32+bob,4,14,"#70452d");rect(x+6,y-32+bob,4,14,"#70452d");
    rect(x-7,y-29+bob,4,3,"#f1e4c5");rect(x+3,y-29+bob,4,3,"#f1e4c5");
    rect(x-6,y-29+bob,2,2,"#35251e");rect(x+4,y-29+bob,2,2,"#35251e");
    rect(x-1,y-27+bob,3,4,"#ad8065");
    rect(x-3,y-23+bob,6,2,"#874151");
    rect(x-12,y-37+bob,24,3,"#d2ad57");
    rect(x-8,y-41+bob,4,5,"#d2ad57");rect(x-1,y-43+bob,4,7,"#e2c76f");rect(x+5,y-41+bob,4,5,"#d2ad57");
    rect(x,y-40+bob,3,3,"#9f3d57");
    rect(x-12,y-19+bob,2,4,"#edcb72");rect(x+10,y-19+bob,2,4,"#edcb72");
    return;
  }
  rect(x-9,y-8+bob,18,24,"#7d7655");
  circle(x,y-13+bob,8,"#bca17e");
  circle(x-3,y-14+bob,1,"#2b2520");circle(x+3,y-14+bob,1,"#2b2520");
}

function drawEnemy(e){
  const stride=Math.sin(gameTime*9+e.x*.05)*2;
  const swing=e.attackAnim>0;
  const swingProgress=swing?1-e.attackAnim/.32:0;
  const facing=Math.atan2(e.facingY||0,e.facingX||1);
  ctx.fillStyle="rgba(22,25,17,.42)";
  ctx.beginPath();ctx.ellipse(e.x,e.y+13,15,5,0,0,Math.PI*2);ctx.fill();
  if(e.type==="goblin"){
    const skin=e.hit>0?"#d2c8a5":"#718843";
    rect(e.x-8,e.y+5+stride,6,9,"#4b4830");rect(e.x+2,e.y+5-stride,6,9,"#4b4830");
    rect(e.x-12,e.y-8,24,17,skin);
    rect(e.x-9,e.y-5,18,12,e.hit>0?"#d2c8a5":"#655139");
    rect(e.x-11,e.y-21,22,18,skin);circle(e.x,e.y-17,11,skin);
    ctx.fillStyle=skin;
    ctx.beginPath();ctx.moveTo(e.x-9,e.y-20);ctx.lineTo(e.x-18,e.y-29);ctx.lineTo(e.x-13,e.y-13);ctx.fill();
    ctx.beginPath();ctx.moveTo(e.x+9,e.y-20);ctx.lineTo(e.x+18,e.y-29);ctx.lineTo(e.x+13,e.y-13);ctx.fill();
    rect(e.x-8,e.y-20,6,5,"#f0e2b3");rect(e.x+3,e.y-20,6,5,"#f0e2b3");
    rect(e.x-6,e.y-19,3,4,"#261d16");rect(e.x+5,e.y-19,3,4,"#261d16");
    rect(e.x-2,e.y-14,4,4,"#4a633a");
    rect(e.x-5,e.y-10,10,3,"#34251c");rect(e.x-4,e.y-10,3,4,"#eee1c1");
    rect(e.x-12,e.y+7,24,3,"#987744");rect(e.x-2,e.y+6,5,5,"#d8b456");
    rect(e.x-17,e.y-3,5,13,"#7c5e3a");rect(e.x+12,e.y-3,5,13,"#7c5e3a");
    ctx.save();
    ctx.translate(e.x+5,e.y-2);
    ctx.rotate(facing+(swing?-1+swingProgress*2:.35));
    rect(-2,-3,9,6,"#718843");
    rect(5,-2,7,4,"#60452f");
    rect(10,-6,8,12,"#8a6540");
    ctx.restore();
  } else {
    const metal=e.hit>0?"#e1d3ac":"#899292";
    rect(e.x-9,e.y+8+stride,7,9,"#383d3a");rect(e.x+2,e.y+8-stride,7,9,"#383d3a");
    rect(e.x-13,e.y-9,26,26,"#6d2d31");
    rect(e.x-10,e.y-6,20,17,metal);
    rect(e.x-7,e.y-4,14,3,"#c6c8b7");
    rect(e.x-7,e.y+3,14,3,"#525b5b");
    circle(e.x,e.y-17,11,metal);
    rect(e.x-12,e.y-20,24,6,"#aeb4b1");
    rect(e.x-8,e.y-17,16,8,"#bca17e");
    rect(e.x-7,e.y-16,5,3,"#f2dfb6");rect(e.x+2,e.y-16,5,3,"#f2dfb6");
    rect(e.x-5,e.y-15,3,3,"#241c16");rect(e.x+3,e.y-15,3,3,"#241c16");
    rect(e.x-1,e.y-13,3,4,"#926d55");rect(e.x-4,e.y-10,8,2,"#392720");
    rect(e.x-15,e.y-20,5,16,"#737e7e");rect(e.x+10,e.y-20,5,16,"#737e7e");
    rect(e.x-17,e.y-2,34,4,"#a8b0ad");
    rect(e.x-4,e.y-1,8,7,"#a88343");
    rect(e.x+13,e.y-5,8,13,"#66472c");
    ctx.save();
    ctx.translate(e.x+7,e.y-2);
    ctx.rotate(facing+(swing?-1.15+swingProgress*2.3:.4));
    rect(-2,-3,8,6,"#aeb4b1");
    rect(5,-2,4,4,"#74512e");
    rect(8,-7,3,14,"#d0a84c");
    rect(11,-2,21,4,"#c6d0d0");
    rect(13,-1,16,1,"#eef1df");
    ctx.fillStyle="#e1e6d8";
    ctx.beginPath();ctx.moveTo(32,-2);ctx.lineTo(38,0);ctx.lineTo(32,2);ctx.closePath();ctx.fill();
    ctx.restore();
  }
  if(e.attackAnim>0){
    ctx.strokeStyle="rgba(221,184,111,.72)";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(e.x,e.y-1,26,facing-.75,facing+.75);ctx.stroke();
  }
  if(e.hitFlash>0){
    ctx.fillStyle="rgba(232,45,37,"+Math.min(.62,e.hitFlash*3.5)+")";
    ctx.fillRect(e.x-14,e.y-31,28,48);
  }
  if(e.health<e.maxHealth){rect(e.x-17,e.y-35,34,6,"#24201c");rect(e.x-16,e.y-34,32,4,"#3d2924");rect(e.x-16,e.y-34,32*(e.health/e.maxHealth),4,"#b74738");}
}

function drawHorse(x,y,moving){
  const gait=moving?Math.sin(gameTime*15)*5:0;
  ctx.fillStyle="rgba(22,25,17,.38)";
  ctx.beginPath();ctx.ellipse(x,y+21,25,7,0,0,Math.PI*2);ctx.fill();
  rect(x-19,y-11,37,22,"#98734d");
  rect(x-12,y-15,20,8,"#ad8b60");
  rect(x+13,y-17,10,13,"#a9875c");
  circle(x+19,y-15,9,"#b69d72");
  rect(x+23,y-13,7,3,"#503b2b");
  circle(x+21,y-18,1.3,"#211a15");
  rect(x+17,y-24,4,6,"#684b35");
  rect(x+24,y-23,5,6,"#60422f");
  rect(x-16,y-3,31,5,"#6e3f31");
  rect(x-3,y-3,7,11,"#d3ae59");
  rect(x-17,y+8,6,14+gait,"#76583c");
  rect(x-6,y+9,6,14-gait,"#76583c");
  rect(x+7,y+9,6,14+gait,"#76583c");
  rect(x+14,y+8,6,14-gait,"#76583c");
  rect(x+19,y-5,12,3,"#5b4431");
  rect(x-22,y-12,7,3,"#75543b");
}

function toggleShop(){
  const shop=document.getElementById("shop");
  if(shop.classList.contains("hidden")){
    shop.classList.remove("hidden");
    paused=true;
  }else{
    closeShop();
  }
  updateHud();
}

function closeShop(){
  document.getElementById("shop").classList.add("hidden");
  paused=false;
}

function buyItem(item){
  if(item==="armor"){
    if(player.coins<12){toast("Недостаточно монет");return;}
    player.coins-=12;
    player.armor=player.maxArmor;
    toast("Кольчуга куплена");
  }else if(item==="apple"){
    if(player.coins<4){toast("Недостаточно монет");return;}
    player.coins-=4;
    player.apples++;
    toast("Яблоко куплено");
  }else if(item==="potion"){
    if(player.coins<20){toast("Недостаточно монет");return;}
    player.coins-=20;
    player.potions++;
    toast("Зелье здоровья куплено");
  }else if(item==="sword"){
    if(player.weaponDamage>=10){toast("Этот меч уже установлен");return;}
    if(player.coins<10){toast("Недостаточно монет");return;}
    player.coins-=10;
    player.weapon="Усовершенствованный меч";
    player.weaponDamage=10;
    toast("Меч улучшен до 10 урона");
  }else if(item==="elite-sword"){
    if(player.weaponDamage>=13){toast("Продвинутый меч уже установлен");return;}
    if(player.coins<20){toast("Недостаточно монет");return;}
    player.coins-=20;
    player.weapon="Продвинутый меч";
    player.weaponDamage=13;
    toast("Меч улучшен до 13 урона");
  }
  updateHud();
}

document.querySelectorAll(".shop-item").forEach(button=>{
  button.addEventListener("click",()=>buyItem(button.dataset.item));
});
document.getElementById("closeShop").addEventListener("click",closeShop);
document.getElementById("useApple").addEventListener("click",()=>{
  if(player.apples<1){toast("Яблоки закончились");return;}
  if(player.health>=player.maxHealth){toast("Здоровье уже полное");return;}
  player.apples--;
  player.health=Math.min(player.maxHealth,player.health+35);
  toast("Восстановлено 35 здоровья");
  updateHud();
});
document.getElementById("usePotion").addEventListener("click",()=>{
  if(player.potions<1){toast("Зелья закончились");return;}
  if(player.health>=player.maxHealth){toast("Здоровье уже полное");return;}
  const restored=Math.ceil(player.maxHealth*.5);
  const actualRestored=Math.min(restored,player.maxHealth-player.health);
  player.potions--;
  player.health+=actualRestored;
  toast("Зелье восстановило "+actualRestored+" здоровья");
  updateHud();
});

function drawMinimap(){
  const mw=180,mh=120,x=canvas.width-mw-24,y=canvas.height-mh-24;
  ctx.fillStyle="rgba(20,25,20,.82)";ctx.fillRect(x,y,mw,mh);ctx.strokeStyle="#85805e";ctx.strokeRect(x,y,mw,mh);
  ctx.fillStyle="#718050";ctx.fillRect(x,y,mw,mh);
  ctx.fillStyle="#4f6548";ctx.fillRect(x,y+mh*.54,mw*.4,mh*.46);
  ctx.fillStyle="#596b45";ctx.fillRect(x+mw*.57,y+mh*.54,mw*.43,mh*.46);
  ctx.fillStyle="#a69b70";ctx.fillRect(x+mw*(720/W),y,mw*.03,mh);
  ctx.fillStyle="#d9c56f";ctx.beginPath();ctx.arc(x+mw*player.x/W,y+mh*player.y/H,4,0,7);ctx.fill();
}

document.getElementById("startButton").addEventListener("click",()=>{
  document.getElementById("start").classList.add("hidden");
  started=true;toast("Найдите князя в Северном замке");
});
document.getElementById("endingMenuButton").addEventListener("click",showMainMenu);
document.getElementById("deathRestartButton").addEventListener("click",restartGame);
document.getElementById("deathContinueButton").addEventListener("click",continueAfterDeath);

updateQuest();

function loop(t){
  const dt=Math.min(.033,(t-last)/1000||0);last=t;
  update(dt);draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
