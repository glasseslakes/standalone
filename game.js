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
const interiorPos={x:160,y:480};
const castlePos={x:160,y:480};
const nestPos={x:160,y:480};
const houseLoot=new Map();
let gameTime = 0;

const player = { x: 760, y: 760, r: 14, speed: 175, dir: 1, dirY: 0, attack: 0, attackCd: 0,
  level: 1, strength: 20, stamina: 100, maxStamina: 100, health: 100, maxHealth: 100,
  invulnerable: 0, dashCd: 0, horse: false, moving: false, walk: 0,
  coins: 0, apples: 0, armor: 0, maxArmor: 100,
  weapon: "Базовый меч", weaponDamage: 5 };

const structures = [
  { type:"house", x:250, y:330, w:170, h:110 }, { type:"house", x:430, y:280, w:150, h:100 },
  { type:"house", x:300, y:500, w:150, h:100 }, { type:"well", x:520, y:440 },
  { type:"house", x:1300,y:350,w:170,h:110 }, { type:"house",x:1480,y:320,w:150,h:100 },
  { type:"house",x:1360,y:520,w:150,h:100 }, { type:"house",x:760,y:920,w:160,h:110 },
  { type:"house",x:940,y:970,w:150,h:100 }, { type:"well",x:1020,y:900 },
  { type:"castle", x:835, y:90, w:310,h:210 }, { type:"castle", x:1450,y:825,w:240,h:170 },
  { type:"cave", x:110,y:1030,w:210,h:130 }
];

const npcs = [
  { id:"prince", name:"Князь Вадим", x:860, y:260, r:15, kind:"prince", talk:0 },
  { id:"peasant1", name:"Крестьянин", x:360, y:440, r:12, kind:"peasant", talk:0 },
  { id:"peasant2", name:"Кузнец", x:1450, y:430, r:12, kind:"peasant", talk:0 },
  { id:"peasant3", name:"Крестьянинка", x:850, y:1010, r:12, kind:"peasant", talk:0 },
  { id:"wife", name:"Леди Елена", x:1540, y:925, r:14, kind:"wife", talk:0 },
];

let enemies = [];
function addGoblin(x,y) { enemies.push({ type:"goblin", x,y,r:12,health:45,maxHealth:45,speed:75,damage:8,hit:0,homeX:x,homeY:y,alive:true,angle:Math.random()*6.28 }); }
function addKnight(x,y) { enemies.push({ type:"knight", x,y,r:15,health:110,maxHealth:110,speed:65,damage:16,hit:0,homeX:x,homeY:y,alive:true,angle:0 }); }
for (let i=0;i<18;i++) addGoblin(100+Math.random()*650, 700+Math.random()*420);
for (let i=0;i<8;i++) addGoblin(1060+Math.random()*580, 650+Math.random()*430);
[[380,105],[1030,140],[1600,900],[1320,760],[1100,520],[1550,110],[700,620],[120,900],[1470,650],[600,1100]].forEach(p=>addKnight(p[0],p[1]));

const horses = [{x:640,y:320},{x:1210,y:780},{x:900,y:560}];

const goblinBoss={
  x:160,y:160,r:23,health:180,maxHealth:180,damage:18,hit:0,alive:true,
  attackCd:0,phase:0
};

function resize() {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
}
addEventListener("resize", resize);
resize();

addEventListener("keydown", e => {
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
  if (["w","a","s","d"," ","shift"].includes(e.key.toLowerCase())) e.preventDefault();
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
  insideHouse = null;
  insideCastle = null;
  insideNest = null;
  document.getElementById("dialog").classList.add("hidden");
  document.getElementById("upgrade").classList.add("hidden");
  document.getElementById("interactHint").classList.add("hidden");
  document.getElementById("start").classList.remove("hidden");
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
    {type:Math.random()<0.55?"apple":"armor", x:225, y:220, taken:false}
  ];
  if(Math.random()<0.6) loot.push({type:"coin", x:150, y:340, amount:1+Math.floor(Math.random()*5), taken:false});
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
    if(nestPos.y>510) exitNest();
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
  if (player.horse) {
    if (Math.hypot(player.horseRef.x-player.x,player.horseRef.y-player.y)<35 || player.horse) {
      player.horse=false;
      if(player.horseRef){player.horseRef.ridden=false;player.horseRef=null;}
      toast("Вы слезли с лошади");
      return;
    }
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
        ["Князь Вадим","Не торопись: рывок и поединки требуют выносливости."]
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
      ["Крестьянин Мартин","Слушай совет старого путника: рывок на Shift может вывести тебя из окружения."],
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
  if(questStage===2) qt.textContent="Войти в замок-гнездо на болотах";
  if(questStage===3) qt.textContent="Спасти Елену в замке";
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

function attack() {
  if(player.attackCd>0) return;
  player.attack=.22; player.attackCd=.38;
  if(insideNest&&goblinBoss.alive){
    if(Math.hypot(goblinBoss.x-nestPos.x,goblinBoss.y-nestPos.y)<goblinBoss.r+50){
      goblinBoss.health-=player.weaponDamage;
      goblinBoss.hit=.18;
      if(goblinBoss.health<=0){
        goblinBoss.alive=false;
        player.coins+=5;
        questStage=3;
        toast("Вождь повержен! Елена ждёт вас");
        updateQuest();
        updateHud();
      }
    }
  }
  for(const e of enemies) if(e.alive){
    if(insideHouse||insideCastle||insideNest) continue;
    const attackRadius=38;
    if(Math.hypot(e.x-player.x,e.y-player.y)<attackRadius+e.r){
      e.health-=player.weaponDamage; e.hit=.18;
      if(e.health<=0) defeat(e);
    }
  }
}

function defeat(e) {
  e.alive=false;
  player.coins+=1;
  toast("Монета +1");
  updateHud();
  xp+=e.type==="knight"?35:18;
  if(xp>=nextXp) levelUp();
  if(e.type==="goblin" && questStage===1) {
    goblinsKilled++;
    if(goblinsKilled>=14) {
      questStage=2;
      toast("Путь в замок-гнездо открыт");
    }
  }
  if(e.type==="knight" && questStage===2) {
    const aliveKnight=enemies.filter(x=>x.type==="knight"&&x.alive).length;
    if(aliveKnight<=3) {
      questStage=3;
      toast("Подземелье очищено — Елена рядом");
    }
  }
  updateQuest();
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

function update(dt) {
  if(!started || paused || dialog) return;
  gameTime+=dt;
  player.attack=Math.max(0,player.attack-dt);player.attackCd=Math.max(0,player.attackCd-dt);
  player.invulnerable=Math.max(0,player.invulnerable-dt);player.dashCd=Math.max(0,player.dashCd-dt);

  let dx=(keys.d?1:0)-(keys.a?1:0)+touchMove.x;
  let dy=(keys.s?1:0)-(keys.w?1:0)+touchMove.y;
  player.moving=Boolean(dx||dy);
  if(dx||dy){ const l=Math.hypot(dx,dy);dx/=l;dy/=l;player.dir=dx||player.dir;player.dirY=dy||0;player.walk+=dt*10;
    if(player.dir<0) player.dir=-1;
    else if(player.dir>0) player.dir=1;
    let speed=player.speed*(player.horse?1.45:1);
    if(keys.shift&&player.stamina>=20&&player.dashCd<=0){speed*=2.25;player.stamina-=20;player.dashCd=.7;}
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
    }
  } else if(player.stamina<player.maxStamina) player.stamina+=18*dt;
  if(keys[" "])attack();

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
      let damage=goblinBoss.damage;
      if(player.armor>0){
        damage=Math.max(3,Math.ceil(damage*.35));
        player.armor=Math.max(0,player.armor-20);
      }
      player.health-=damage;
      player.invulnerable=.8;
      goblinBoss.attackCd=1.2;
      if(player.health<=0){
        player.health=player.maxHealth;
        nestPos.x=160;
        nestPos.y=480;
        toast("Босс вас победил — попробуйте снова");
      }
    }
  }

  for(const e of enemies) if(e.alive){
    if(insideHouse||insideCastle||insideNest) continue;
    e.hit=Math.max(0,e.hit-dt);
    const dist=Math.hypot(player.x-e.x,player.y-e.y);
    if(dist<290){
      const a=Math.atan2(player.y-e.y,player.x-e.x);
      e.x+=Math.cos(a)*e.speed*dt;e.y+=Math.sin(a)*e.speed*dt;
      if(dist<e.r+18&&player.invulnerable<=0){
        let damage=e.damage;
        if(player.armor>0){
          damage=Math.max(2,Math.ceil(damage*.35));
          player.armor=Math.max(0,player.armor-12);
        }
        player.health-=damage;player.invulnerable=.75;
        if(player.health<=0){
          player.health=player.maxHealth;player.x=760;player.y=760;toast("Ты пал, но клятва зовёт тебя снова");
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
    if(nestPos.y>510)label="выйти из гнезда";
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
  document.getElementById("shopCoins").textContent=player.coins;
  document.getElementById("armorText").textContent=player.armor>0?player.armor+" / "+player.maxArmor:"Нет";
  document.getElementById("armorFill").style.width=(player.armor/player.maxArmor*100)+"%";
  document.getElementById("weaponText").textContent=player.weapon+" "+player.weaponDamage;
}

function worldToScreen(x,y){return{x:x-camera.x,y:y-camera.y};}

function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),w,h);}
function circle(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(Math.round(x),Math.round(y),r,0,Math.PI*2);ctx.fill();}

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
    circle(x,y,3+(i%3),"#596c47");
  }
  rect(82,70,156,18,"#70482f");
  rect(95,88,130,16,"#5e3928");
  rect(144,525,48,57,"#1d2119");
  rect(150,531,36,51,"#12150f");
  ctx.restore();

  if(goblinBoss.alive){
    ctx.save();
    ctx.translate(originX+goblinBoss.x*scale,originY+goblinBoss.y*scale);
    ctx.scale(scale,scale);
    rect(-23,-18,46,38,goblinBoss.hit>0?"#d2c8a5":"#60733e");
    circle(0,-25,18,"#718843");
    rect(-28,-31,7,6,"#d9dfb5");
    rect(21,-31,7,6,"#d9dfb5");
    rect(-20,-48,40,7,"#300");
    rect(-20,-48,40*(goblinBoss.health/goblinBoss.maxHealth),7,"#9f3f32");
    ctx.restore();
  }else{
    ctx.save();
    ctx.translate(originX+goblinBoss.x*scale,originY+goblinBoss.y*scale);
    ctx.scale(scale,scale);
    rect(-18,-8,36,16,"#4a3024");
    ctx.restore();
  }

  ctx.save();
  ctx.translate(originX+nestPos.x*scale,originY+nestPos.y*scale);
  ctx.scale(scale,scale);
  drawPlayerAt(0,0);
  ctx.restore();
}

function draw(){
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

  // vegetation
  for(let i=0;i<170;i++){
    const x=(i*239)%W,y=(i*173)%H;
    if(x>700&&x<1120&&y>350&&y<650)continue;
    if(i%5===0)drawTree(x,y);
    else if(i%3===0){rect(x,y,3,12,"#3f6338");circle(x,y,5,"#587b45");}
  }

  drawStructures();
  for(const h of horses) if(!h.ridden) drawHorse(h.x,h.y);
  for(const n of npcs) drawNpc(n);
  for(const e of enemies) if(e.alive) drawEnemy(e);
  drawPlayer();
  ctx.restore();
  drawMinimap();
}

function drawTree(x,y){
  rect(x-4,y+8,8,18,"#5a4430");
  circle(x,y,16,"#315337");circle(x-10,y-5,10,"#3d6540");circle(x+9,y-7,11,"#2e4d33");
}

function drawStructures(){
  for(const s of structures){
    if(s.type==="house"){drawHouse(s.x,s.y,s.w,s.h)}
    if(s.type==="well"){rect(s.x-25,s.y-20,50,40,"#9a9275");circle(s.x,s.y-7,15,"#4b5549");rect(s.x-30,s.y-28,60,8,"#65553c")}
    if(s.type==="castle"){drawCastle(s.x,s.y,s.w,s.h)}
    if(s.type==="cave"){rect(s.x,s.y,s.w,s.h,"#3e4437");circle(s.x+s.w/2,s.y+s.h*.7,52,"#171a16");rect(s.x+s.w/2-48,s.y+s.h*.7-10,96,55,"#11140f")}
  }
}

function drawHouse(x,y,w,h){
  rect(x-8,y+h-8,w+16,20,"#8b8063");
  ctx.fillStyle="#5b4533";ctx.beginPath();ctx.moveTo(x-12,y+15);ctx.lineTo(x+w/2,y-25);ctx.lineTo(x+w+12,y+15);ctx.closePath();ctx.fill();
  rect(x,y+10,w,h-10,"#ad9972");rect(x+w*.43,y+h*.45,26,h*.55,"#4c3929");
  rect(x+20,y+38,24,22,"#6a8c91");rect(x+w-44,y+38,24,22,"#6a8c91");
}

function drawCastle(x,y,w,h){
  rect(x,y,w,h,"#777968");rect(x-18,y-35,52,70,"#686d60");rect(x+w-34,y-35,52,70,"#686d60");
  ctx.fillStyle="#565b51";ctx.beginPath();ctx.moveTo(x-18,y-35);ctx.lineTo(x+8,y-65);ctx.lineTo(x+34,y-35);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(x+w-34,y-35);ctx.lineTo(x+w-8,y-65);ctx.lineTo(x+w+18,y-35);ctx.closePath();ctx.fill();
  rect(x+w/2-35,y+h-75,70,75,"#34362f");rect(x+w/2-28,y+h-68,56,68,"#20231f");
  rect(x+30,y+55,28,40,"#454a40");rect(x+w-58,y+55,28,40,"#454a40");
}

function drawPlayerAt(x,y){
  const bob=player.moving?Math.round(Math.sin(player.walk)*2):0;
  rect(x-10,y-9+bob,20,23,player.armor>0?"#7e91a9":"#a8adb2");
  circle(x,y-14+bob,10,"#6e7e82");
  circle(x-4,y-15+bob,1.5,"#18201d");
  circle(x+4,y-15+bob,1.5,"#18201d");
  rect(x-8,y-20+bob,16,5,"#bdc4c3");
  rect(x-14,y+10+bob,28,7,"#59666a");
  if(player.attack>0){
    ctx.save();
    ctx.translate(x+player.dir*18,y+player.dirY*14+bob);
    ctx.rotate(player.dir*Math.sin(player.attack*14)*.55);
    rect(-3,-3,28,6,"#ddd6bd");
    ctx.restore();
  }
}

function drawPlayer(){
  const p=player;
  if(p.invulnerable>0&&Math.floor(p.invulnerable*10)%2)return;
  const bob=p.moving?Math.round(Math.sin(p.walk)*2):0;
  if(p.attack>0){
    ctx.save();
    ctx.strokeStyle="rgba(226,215,171,.58)";
    ctx.lineWidth=5;
    ctx.beginPath();
    ctx.arc(p.x,p.y,38,0,Math.PI*2);
    ctx.stroke();
    ctx.restore();
  }
  if(p.horse){
    rect(p.x-18,p.y-8,36,24,"#9a8a63");circle(p.x+17,p.y-8,9,"#ac9a70");rect(p.x-25,p.y+9,8,18,"#806e4e");rect(p.x+17,p.y+9,8,18,"#806e4e");
  }
  rect(p.x-10,p.y-9+bob,20,23,p.armor>0?"#7e91a9":"#a8adb2");
  circle(p.x,p.y-14+bob,10,"#6e7e82");
  circle(p.x-4,p.y-15+bob,1.5,"#18201d");circle(p.x+4,p.y-15+bob,1.5,"#18201d");
  rect(p.x-8,p.y-20+bob,16,5,"#bdc4c3");
  rect(p.x-14,p.y+10+bob,28,7,"#59666a");
  if(p.attack>0){
    ctx.save();ctx.translate(p.x+p.dir*18,p.y+p.dirY*14+bob);ctx.rotate(p.dir*Math.sin(p.attack*14)*.55);
    rect(-3,-3,28,6,"#ddd6bd");ctx.restore();
  }
}

function drawNpc(n){
  let c=n.kind==="prince"?"#7e3140":n.kind==="wife"?"#9a7545":"#7d7655";
  const bob=Math.round((n.walk||0)*1.5);
  rect(n.x-9,n.y-8+bob,18,24,c);
  circle(n.x,n.y-13+bob,8,n.kind==="wife"?"#d8b69a":"#bca17e");
  circle(n.x-3,n.y-14+bob,1,"#2b2520");circle(n.x+3,n.y-14+bob,1,"#2b2520");
  if(n.kind==="prince"){rect(n.x-11,n.y-24,22,5,"#c3a64a");rect(n.x-7,n.y-27,14,4,"#c3a64a");}
  if(n.kind==="wife"){rect(n.x-12,n.y-19,24,5,"#ded0a3");}
}

function drawEnemy(e){
  if(e.type==="goblin"){
    rect(e.x-10,e.y-7,20,20,e.hit>0?"#d2c8a5":"#60733e");circle(e.x,e.y-11,9,"#718843");
    rect(e.x-13,e.y-14,5,4,"#d9dfb5");rect(e.x+8,e.y-14,5,4,"#d9dfb5");
  } else {
    rect(e.x-12,e.y-10,24,25,e.hit>0?"#cab47c":"#6d2d31");circle(e.x,e.y-14,10,"#8b9493");
    rect(e.x-14,e.y-18,28,5,"#aaa");
  }
  if(e.health<e.maxHealth){rect(e.x-16,e.y-28,32,5,"#300");rect(e.x-16,e.y-28,32*(e.health/e.maxHealth),5,"#9f3f32");}
}

function drawHorse(x,y){
  rect(x-19,y-10,38,22,"#a08a63");circle(x+18,y-11,9,"#b69d72");rect(x-17,y+9,7,17,"#7d6949");rect(x+11,y+9,7,17,"#7d6949");
  rect(x+24,y-15,5,14,"#5b4b37");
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
  }else if(item==="sword"){
    if(player.weaponDamage>=7){toast("Этот меч уже установлен");return;}
    if(player.coins<10){toast("Недостаточно монет");return;}
    player.coins-=10;
    player.weapon="Усовершенствованный меч";
    player.weaponDamage=7;
    toast("Меч улучшен до 7 урона");
  }else if(item==="elite-sword"){
    if(player.weaponDamage>=10){toast("Продвинутый меч уже установлен");return;}
    if(player.coins<20){toast("Недостаточно монет");return;}
    player.coins-=20;
    player.weapon="Продвинутый меч";
    player.weaponDamage=10;
    toast("Меч улучшен до 10 урона");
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

updateQuest();

function loop(t){
  const dt=Math.min(.033,(t-last)/1000||0);last=t;
  update(dt);draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
