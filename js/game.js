const GAME_WIDTH = 480;
const GAME_HEIGHT = 800;
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

function configureCanvas() {
    canvas.width = GAME_WIDTH;
    canvas.height = GAME_HEIGHT;
}

function getPointerPosition(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY
    };
}

configureCanvas();

// UI elements
const scoreDisplay = document.getElementById('score-display');
const gameOverScreen = document.getElementById('game-over-screen');
const finalScore = document.getElementById('final-score');
const restartBtn = document.getElementById('restart-btn');
const victoryScreen = document.getElementById('victory-screen');
const victoryScore = document.getElementById('victory-score');
const victoryRestartBtn = document.getElementById('victory-restart-btn');
const musicToggle = document.getElementById('music-toggle');

// Audio System using Web Audio API for synthetic BGM
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
let bgmOscillator = null;
let bgmGainNode = null;
let isMusicPlaying = false;

// A simple sequence of notes (frequencies in Hz) for an arcade feel
const bgmNotes = [
    220, 220, 330, 330, 293.66, 293.66, 261.63, 261.63,
    220, 220, 196, 196, 220, 220, 330, 330
];
let currentNoteIndex = 0;
let bgmInterval = null;

function playNextNote() {
    if (!isMusicPlaying || audioCtx.state !== 'running') return;
    
    const freq = bgmNotes[currentNoteIndex];
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    
    gain.gain.setValueAtTime(0.05, audioCtx.currentTime); // low volume
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.15);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + 0.15);
    
    currentNoteIndex = (currentNoteIndex + 1) % bgmNotes.length;
}

function startBGM() {
    if (isMusicPlaying) return;
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    isMusicPlaying = true;
    musicToggle.innerText = '🔊';
    if (!bgmInterval) {
        bgmInterval = setInterval(playNextNote, 200); // 200ms per note (16th notes at 75BPM)
    }
}

function stopBGM() {
    isMusicPlaying = false;
    musicToggle.innerText = '🔇';
    if (bgmInterval) {
        clearInterval(bgmInterval);
        bgmInterval = null;
    }
}

function toggleBGM() {
    if (isMusicPlaying) {
        stopBGM();
    } else {
        startBGM();
    }
}

musicToggle.addEventListener('click', toggleBGM);

// Auto-start music on first user interaction to comply with browser autoplay policies
const startMusicOnInteract = () => {
    startBGM();
    document.removeEventListener('pointerdown', startMusicOnInteract);
    document.removeEventListener('keydown', startMusicOnInteract);
};
document.addEventListener('pointerdown', startMusicOnInteract);
document.addEventListener('keydown', startMusicOnInteract);

// Game state
let score = 0;
let isGameOver = false;
let isVictory = false;
let animationId;
let frames = 0;

// Entities arrays
let bullets = [];
let enemies = [];
let particles = [];
let powerups = [];

// Input
const keys = {
    ArrowLeft: false,
    ArrowRight: false,
    ArrowUp: false,
    ArrowDown: false,
    Space: false
};

window.addEventListener('keydown', (e) => {
    if (keys.hasOwnProperty(e.code)) {
        keys[e.code] = true;
    }
});

window.addEventListener('keyup', (e) => {
    if (keys.hasOwnProperty(e.code)) {
        keys[e.code] = false;
    }
});

// Mouse/Touch input
const dragControl = {
    active: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
    pendingX: 0,
    pendingY: 0,
    sensitivity: 1,
    maxDelta: 28
};

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function startDrag(pointerId, x, y) {
    dragControl.active = true;
    dragControl.pointerId = pointerId;
    dragControl.lastX = x;
    dragControl.lastY = y;
    dragControl.pendingX = 0;
    dragControl.pendingY = 0;
}

function updateDrag(x, y) {
    if (!dragControl.active) return;

    const deltaX = clamp((x - dragControl.lastX) * dragControl.sensitivity, -dragControl.maxDelta, dragControl.maxDelta);
    const deltaY = clamp((y - dragControl.lastY) * dragControl.sensitivity, -dragControl.maxDelta, dragControl.maxDelta);

    dragControl.pendingX += deltaX;
    dragControl.pendingY += deltaY;
    dragControl.lastX = x;
    dragControl.lastY = y;
}

function endDrag(pointerId = null) {
    if (pointerId !== null && dragControl.pointerId !== pointerId) return;
    dragControl.active = false;
    dragControl.pointerId = null;
    dragControl.pendingX = 0;
    dragControl.pendingY = 0;
}

canvas.addEventListener('pointerdown', (e) => {
    const point = getPointerPosition(e.clientX, e.clientY);
    startDrag(e.pointerId, point.x, point.y);
    if (canvas.setPointerCapture) {
        canvas.setPointerCapture(e.pointerId);
    }
});

canvas.addEventListener('pointermove', (e) => {
    if (!dragControl.active || dragControl.pointerId !== e.pointerId) return;
    const point = getPointerPosition(e.clientX, e.clientY);
    updateDrag(point.x, point.y);
});

canvas.addEventListener('pointerup', (e) => {
    endDrag(e.pointerId);
    if (canvas.releasePointerCapture && canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
    }
});

canvas.addEventListener('pointercancel', (e) => {
    endDrag(e.pointerId);
    if (canvas.releasePointerCapture && canvas.hasPointerCapture && canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
    }
});

window.addEventListener('blur', () => {
    endDrag();
});


// Player Class
class Player {
    constructor() {
        this.width = 40;
        this.height = 40;
        this.x = canvas.width / 2 - this.width / 2;
        this.y = canvas.height - 80;
        this.speed = 2; // initial slower speed
        this.maxSpeed = 8;
        this.bulletSpeed = -4; // initial slower bullet speed
        this.color = '#00f';
        this.shootTimer = 0;
        this.shootInterval = 15; // lower is faster
        this.powerLevel = 1;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x + this.width / 2, this.y + this.height / 2);

        // Core Body
        ctx.fillStyle = '#00a8ff';
        ctx.beginPath();
        ctx.moveTo(0, -20);
        ctx.lineTo(8, -5);
        ctx.lineTo(8, 15);
        ctx.lineTo(-8, 15);
        ctx.lineTo(-8, -5);
        ctx.closePath();
        ctx.fill();

        // Cockpit
        ctx.fillStyle = '#c8d6e5';
        ctx.beginPath();
        ctx.ellipse(0, -5, 4, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Main Wings
        ctx.fillStyle = '#0097e6';
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(25, 10);
        ctx.lineTo(25, 15);
        ctx.lineTo(8, 10);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.lineTo(-25, 10);
        ctx.lineTo(-25, 15);
        ctx.lineTo(-8, 10);
        ctx.closePath();
        ctx.fill();

        // Tail Wings
        ctx.fillStyle = '#0097e6';
        ctx.beginPath();
        ctx.moveTo(6, 12);
        ctx.lineTo(15, 18);
        ctx.lineTo(15, 20);
        ctx.lineTo(6, 18);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(-6, 12);
        ctx.lineTo(-15, 18);
        ctx.lineTo(-15, 20);
        ctx.lineTo(-6, 18);
        ctx.closePath();
        ctx.fill();

        // Engine flames
        if (frames % 4 < 2) {
            ctx.fillStyle = '#ff9f43';
            ctx.beginPath();
            ctx.moveTo(-4, 15);
            ctx.lineTo(4, 15);
            ctx.lineTo(0, 25 + Math.random() * 5);
            ctx.closePath();
            ctx.fill();
            
            ctx.fillStyle = '#feca57';
            ctx.beginPath();
            ctx.moveTo(-2, 15);
            ctx.lineTo(2, 15);
            ctx.lineTo(0, 20 + Math.random() * 3);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }

    update() {
        // Keyboard movement
        if (keys.ArrowLeft) this.x -= this.speed;
        if (keys.ArrowRight) this.x += this.speed;
        if (keys.ArrowUp) this.y -= this.speed;
        if (keys.ArrowDown) this.y += this.speed;

        this.x += dragControl.pendingX;
        this.y += dragControl.pendingY;
        dragControl.pendingX = 0;
        dragControl.pendingY = 0;

        // Increase speed over time
        if (frames % 60 === 0 && this.speed < this.maxSpeed) {
            this.speed += 0.05;
        }

        // Boundaries
        if (this.x < 0) this.x = 0;
        if (this.x + this.width > canvas.width) this.x = canvas.width - this.width;
        if (this.y < 0) this.y = 0;
        if (this.y + this.height > canvas.height) this.y = canvas.height - this.height;

        // Shooting
        this.shootTimer++;
        if (this.shootTimer >= this.shootInterval) {
            this.shoot();
            this.shootTimer = 0;
        }
    }

    shoot() {
        if (this.powerLevel === 1) {
            bullets.push(new Bullet(this.x + this.width / 2, this.y, this.bulletSpeed, '#ffe66d', 0, 'player'));
        } else if (this.powerLevel === 2) {
            bullets.push(new Bullet(this.x + this.width / 4, this.y + 10, this.bulletSpeed, '#ffe66d', 0, 'player'));
            bullets.push(new Bullet(this.x + this.width * 3/4, this.y + 10, this.bulletSpeed, '#ffe66d', 0, 'player'));
        } else {
            bullets.push(new Bullet(this.x + this.width / 2, this.y, this.bulletSpeed, '#ffe66d', 0, 'player'));
            bullets.push(new Bullet(this.x, this.y + 10, this.bulletSpeed, '#ffe66d', -2, 'player'));
            bullets.push(new Bullet(this.x + this.width, this.y + 10, this.bulletSpeed, '#ffe66d', 2, 'player'));
        }
    }
}

class Bullet {
    constructor(x, y, speed, color, vx = 0, kind = 'player') {
        this.x = x;
        this.y = y;
        this.speed = speed;
        this.vx = vx;
        this.kind = kind;
        this.radius = kind === 'enemy' ? 6 : 4;
        this.color = color;
        this.markedForDeletion = false;
    }
    
    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(Math.atan2(this.speed, this.vx || 0) + Math.PI / 2);

        if (this.kind === 'enemy') {
            ctx.fillStyle = this.color;
            ctx.beginPath();
            ctx.moveTo(0, 10);
            ctx.lineTo(-5, 4);
            ctx.lineTo(-4, -8);
            ctx.lineTo(0, -12);
            ctx.lineTo(4, -8);
            ctx.lineTo(5, 4);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#ffd166';
            ctx.beginPath();
            ctx.moveTo(-2, -8);
            ctx.lineTo(0, -14);
            ctx.lineTo(2, -8);
            ctx.closePath();
            ctx.fill();
        } else {
            ctx.fillStyle = this.color;
            ctx.fillRect(-3, -11, 6, 18);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-1, -9, 2, 12);
        }

        ctx.restore();
    }
    
    update() {
        this.y += this.speed;
        this.x += this.vx;
        if (this.y < 0 || this.y > canvas.height || this.x < 0 || this.x > canvas.width) {
            this.markedForDeletion = true;
        }
    }
}

class Enemy {
    constructor(x, y, speed, type) {
        this.x = x;
        this.y = y;
        this.speed = speed;
        this.type = type; // 1 = normal, 2 = fast, 3 = tough
        this.markedForDeletion = false;
        this.shootTimer = Math.floor(Math.random() * 90);
        
        if (type === 1) {
            this.width = 40;
            this.height = 40;
            this.color = '#f00';
            this.hp = 1;
            this.score = 10;
            this.shootInterval = 180;
            this.bulletSpeed = 4;
        } else if (type === 2) {
            this.width = 30;
            this.height = 30;
            this.color = '#f80';
            this.hp = 1;
            this.score = 20;
            this.speed *= 1.5;
            this.shootInterval = 140;
            this.bulletSpeed = 4.8;
        } else {
            this.width = 60;
            this.height = 60;
            this.color = '#800';
            this.hp = 5;
            this.score = 50;
            this.speed *= 0.8;
            this.shootInterval = 220;
            this.bulletSpeed = 4.5;
        }
    }
    
    draw() {
        ctx.save();
        ctx.translate(this.x + this.width / 2, this.y + this.height / 2);
        
        if (this.type === 1) { // Normal - Tie Fighter style
            // Wings
            ctx.fillStyle = '#2d3436';
            ctx.fillRect(-20, -15, 6, 30);
            ctx.fillRect(14, -15, 6, 30);
            
            // Wing connectors
            ctx.fillStyle = '#636e72';
            ctx.fillRect(-14, -2, 10, 4);
            ctx.fillRect(4, -2, 10, 4);
            
            // Main Body (Cockpit)
            ctx.fillStyle = '#b2bec3';
            ctx.beginPath();
            ctx.arc(0, 0, 10, 0, Math.PI * 2);
            ctx.fill();
            
            // Cockpit window
            ctx.fillStyle = '#ff7675';
            ctx.beginPath();
            ctx.arc(0, 2, 5, 0, Math.PI * 2);
            ctx.fill();
            
        } else if (this.type === 2) { // Fast - Stealth Bomber style
            // Main Body
            ctx.fillStyle = '#2d3436';
            ctx.beginPath();
            ctx.moveTo(0, 20); // nose
            ctx.lineTo(20, -10); // right wing tip
            ctx.lineTo(5, -15); // right inner
            ctx.lineTo(0, -10); // center tail
            ctx.lineTo(-5, -15); // left inner
            ctx.lineTo(-20, -10); // left wing tip
            ctx.closePath();
            ctx.fill();
            
            // Glowing edges / accents
            ctx.strokeStyle = '#fdcb6e';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, 15);
            ctx.lineTo(15, -5);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, 15);
            ctx.lineTo(-15, -5);
            ctx.stroke();
            
            // Engine glow
            ctx.fillStyle = '#00cec9';
            ctx.beginPath();
            ctx.arc(0, -12, 3, 0, Math.PI * 2);
            ctx.fill();
            
        } else { // Tough - Gunship style
            // Main Hull
            ctx.fillStyle = '#2f3640';
            ctx.beginPath();
            ctx.moveTo(-15, -20);
            ctx.lineTo(15, -20);
            ctx.lineTo(20, 0);
            ctx.lineTo(10, 25);
            ctx.lineTo(-10, 25);
            ctx.lineTo(-20, 0);
            ctx.closePath();
            ctx.fill();
            
            // Armor plating
            ctx.fillStyle = '#718093';
            ctx.fillRect(-10, -15, 20, 15);
            ctx.fillStyle = '#e1b12c'; // Warning stripe
            ctx.fillRect(-5, 5, 10, 5);
            
            // Weapon pods
            ctx.fillStyle = '#c23616';
            ctx.fillRect(-25, -10, 8, 20);
            ctx.fillRect(17, -10, 8, 20);
            
            // Cannons
            ctx.fillStyle = '#f5f6fa';
            ctx.fillRect(-23, 10, 4, 15);
            ctx.fillRect(19, 10, 4, 15);
        }
        
        ctx.restore();
    }
    
    update() {
        this.y += this.speed;

        this.shootTimer++;
        if (this.canShoot()) {
            this.shoot();
            this.shootTimer = 0;
        }

        if (this.y > canvas.height) {
            this.markedForDeletion = true;
        }
    }

    canShoot() {
        if (this.y < 80 || this.markedForDeletion) return false;
        if (this.shootTimer < this.shootInterval) return false;

        if (this.type === 1) return Math.random() < 0.45;
        if (this.type === 2) return Math.random() < 0.55;
        return Math.random() < 0.35;
    }

    shoot() {
        const centerX = this.x + this.width / 2;
        const bulletY = this.y + this.height;

        if (this.type === 3) {
            const leftBullet = new Bullet(centerX - 12, bulletY, this.bulletSpeed, '#ff7675', -0.6, 'enemy');
            const rightBullet = new Bullet(centerX + 12, bulletY, this.bulletSpeed, '#ff7675', 0.6, 'enemy');
            bullets.push(leftBullet, rightBullet);
            return;
        }

        const bullet = new Bullet(centerX, bulletY, this.bulletSpeed, this.type === 2 ? '#00cec9' : '#ff7675', 0, 'enemy');
        bullets.push(bullet);
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.radius = Math.random() * 3 + 1;
        this.color = color;
        this.vx = (Math.random() - 0.5) * 5;
        this.vy = (Math.random() - 0.5) * 5;
        this.life = 1;
        this.decay = Math.random() * 0.05 + 0.02;
        this.markedForDeletion = false;
    }
    
    draw() {
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
    
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
        if (this.life <= 0) {
            this.markedForDeletion = true;
        }
    }
}

class PowerUp {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 20;
        this.height = 20;
        this.speed = 2;
        this.color = '#0f0';
        this.markedForDeletion = false;
        
        // type 1: increase shoot rate, type 2: multi-shot, type 3: bullet speed
        this.type = Math.floor(Math.random() * 3) + 1;
        if (this.type === 2) this.color = '#0ff';
        else if (this.type === 3) this.color = '#ff0';
    }
    
    draw() {
        const centerX = this.x + this.width / 2;
        const centerY = this.y + this.height / 2;
        const radius = this.width / 2;

        ctx.fillStyle = this.color;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const angle = Math.PI / 3 * i - Math.PI / 6;
            const px = centerX + Math.cos(angle) * radius;
            const py = centerY + Math.sin(angle) * radius;
            if (i === 0) {
                ctx.moveTo(px, py);
            } else {
                ctx.lineTo(px, py);
            }
        }
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '12px Arial';
        ctx.fillText(this.type === 1 ? 'S' : (this.type === 2 ? 'M' : 'V'), centerX, centerY);
    }
    
    update() {
        this.y += this.speed;
        if (this.y > canvas.height) {
            this.markedForDeletion = true;
        }
    }
}

function spawnPowerUp(x, y) {
    if (Math.random() < 0.1) { // 10% chance on enemy death
        powerups.push(new PowerUp(x, y));
    }
}

function createExplosion(x, y, color) {
    for (let i = 0; i < 15; i++) {
        particles.push(new Particle(x, y, color));
    }
}

let player = new Player();

function init() {
    score = 0;
    isGameOver = false;
    isVictory = false;
    frames = 0;
    bullets = [];
    enemies = [];
    particles = [];
    powerups = [];
    boss = null;
    bossSpawned = false;
    player = new Player();
    
    scoreDisplay.innerText = `分数: ${score}`;
    gameOverScreen.classList.add('hidden');
    victoryScreen.classList.add('hidden');
    
    endDrag();
    
    animate();
}

function drawBackground() {
    // simple scrolling stars
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.fillStyle = 'white';
    for(let i=0; i<50; i++) {
        const x = (Math.sin(i * 123.45) * 0.5 + 0.5) * canvas.width;
        let y = ((Math.cos(i * 321.12) * 0.5 + 0.5) * canvas.height + frames * (1 + i%3)) % canvas.height;
        ctx.fillRect(x, y, 2, 2);
    }
}

class Boss {
    constructor() {
        this.width = 150;
        this.height = 100;
        this.x = canvas.width / 2 - this.width / 2;
        this.y = -this.height;
        this.speed = 2;
        this.hp = 100;
        this.maxHp = 100;
        this.color = '#a0a';
        this.markedForDeletion = false;
        this.direction = 1;
        this.shootTimer = 0;
    }
    
    draw() {
        ctx.save();
        ctx.translate(this.x + this.width / 2, this.y + this.height / 2);
        
        // Boss Main Body
        ctx.fillStyle = '#6c5ce7';
        ctx.beginPath();
        ctx.moveTo(0, 50);
        ctx.lineTo(-75, 0);
        ctx.lineTo(-60, -30);
        ctx.lineTo(-20, -50);
        ctx.lineTo(20, -50);
        ctx.lineTo(60, -30);
        ctx.lineTo(75, 0);
        ctx.closePath();
        ctx.fill();

        // Details / Cockpit
        ctx.fillStyle = '#a29bfe';
        ctx.beginPath();
        ctx.ellipse(0, -10, 20, 30, 0, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#fd79a8';
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 15, 0, 0, Math.PI * 2);
        ctx.fill();

        // Wings
        ctx.fillStyle = '#4834d4';
        ctx.beginPath();
        ctx.moveTo(-75, 0);
        ctx.lineTo(-100, -20);
        ctx.lineTo(-60, -30);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(75, 0);
        ctx.lineTo(100, -20);
        ctx.lineTo(60, -30);
        ctx.closePath();
        ctx.fill();

        // Thrusters
        ctx.fillStyle = '#d63031';
        ctx.fillRect(-40, -50, 15, 10);
        ctx.fillRect(25, -50, 15, 10);

        if (frames % 6 < 3) {
            ctx.fillStyle = '#ff7675';
            ctx.beginPath();
            ctx.arc(-32.5, -50, 8, Math.PI, 0);
            ctx.arc(32.5, -50, 8, Math.PI, 0);
            ctx.fill();
        }

        ctx.restore();
        
        // HP Bar
        ctx.fillStyle = '#f00';
        ctx.fillRect(this.x, this.y - 15, this.width, 10);
        ctx.fillStyle = '#0f0';
        ctx.fillRect(this.x, this.y - 15, this.width * (this.hp / this.maxHp), 10);
    }
    
    update() {
        if (this.y < 50) {
            this.y += this.speed;
        } else {
            this.x += this.speed * this.direction;
            if (this.x <= 0 || this.x + this.width >= canvas.width) {
                this.direction *= -1;
            }
            
            this.shootTimer++;
            if (this.shootTimer > 60) {
                this.shoot();
                this.shootTimer = 0;
            }
        }
    }
    
    shoot() {
        // Boss shoots 5 bullets
        for (let i = 0; i < 5; i++) {
            const vx = (i - 2) * 2;
            const b = new Bullet(this.x + this.width / 2, this.y + this.height, 5, '#ff4d6d', vx, 'enemy');
            bullets.push(b);
        }
    }
}

let boss = null;
let bossSpawned = false;

function spawnEnemy() {
    if (bossSpawned) return;
    
    if (score >= 500 && !bossSpawned) {
        boss = new Boss();
        bossSpawned = true;
        return;
    }
    let type = 1;
    const rand = Math.random();
    if (rand < 0.2) type = 2; // 20% fast
    else if (rand < 0.3) type = 3; // 10% tough
    
    let width = type === 2 ? 30 : (type === 3 ? 60 : 40);
    const x = Math.random() * (canvas.width - width);
    const speed = Math.random() * 2 + 2;
    enemies.push(new Enemy(x, -width, speed, type));
}

function checkCollisions() {
    // Bullets hit enemies or boss or player
    bullets.forEach(b => {
        if (b.kind === 'enemy') {
            // Enemy bullets hit player
            if (!b.markedForDeletion &&
                player.x < b.x + b.radius &&
                player.x + player.width > b.x - b.radius &&
                player.y < b.y + b.radius &&
                player.y + player.height > b.y - b.radius) {
                
                gameOver();
            }
            return;
        }

        // Player bullets hit enemies
        enemies.forEach(e => {
            if (!b.markedForDeletion && !e.markedForDeletion &&
                b.x > e.x && b.x < e.x + e.width &&
                b.y > e.y && b.y < e.y + e.height) {
                
                b.markedForDeletion = true;
                e.hp -= 1;
                
                if (e.hp <= 0) {
                    e.markedForDeletion = true;
                    score += e.score;
                    scoreDisplay.innerText = `分数: ${score}`;
                    createExplosion(e.x + e.width/2, e.y + e.height/2, e.color);
                    spawnPowerUp(e.x + e.width/2, e.y + e.height/2);
                } else {
                    createExplosion(b.x, b.y, '#fff');
                }
            }
        });

        // Player bullets hit Boss
        if (boss && !b.markedForDeletion && !boss.markedForDeletion &&
            b.x > boss.x && b.x < boss.x + boss.width &&
            b.y > boss.y && b.y < boss.y + boss.height) {
            
            b.markedForDeletion = true;
            boss.hp -= 1;
            
            if (boss.hp <= 0) {
                boss.markedForDeletion = true;
                score += 1000;
                scoreDisplay.innerText = `分数: ${score}`;
                createExplosion(boss.x + boss.width/2, boss.y + boss.height/2, boss.color);
                setTimeout(victory, 1000);
            } else {
                createExplosion(b.x, b.y, '#fff');
            }
        }
    });

    // Enemies hit player
    enemies.forEach(e => {
        if (!e.markedForDeletion &&
            player.x < e.x + e.width &&
            player.x + player.width > e.x &&
            player.y < e.y + e.height &&
            player.y + player.height > e.y) {
            
            gameOver();
        }
    });

    // Boss hits player
    if (boss && !boss.markedForDeletion &&
        player.x < boss.x + boss.width &&
        player.x + player.width > boss.x &&
        player.y < boss.y + boss.height &&
        player.y + player.height > boss.y) {
        
        gameOver();
    }

    // Powerups hit player
    powerups.forEach(p => {
        if (!p.markedForDeletion &&
            player.x < p.x + p.width &&
            player.x + player.width > p.x &&
            player.y < p.y + p.height &&
            player.y + player.height > p.y) {
            
            p.markedForDeletion = true;
            if (p.type === 1) {
                player.shootInterval = Math.max(5, player.shootInterval - 2);
            } else if (p.type === 2) {
                player.powerLevel = Math.min(3, player.powerLevel + 1);
            } else if (p.type === 3) {
                player.bulletSpeed = Math.max(-15, player.bulletSpeed - 2); // gets faster upwards
            }
        }
    });
}

function gameOver() {
    isGameOver = true;
    finalScore.innerText = `得分: ${score}`;
    gameOverScreen.classList.remove('hidden');
}

function victory() {
    isVictory = true;
    victoryScore.innerText = `得分: ${score}`;
    victoryScreen.classList.remove('hidden');
}

function animate() {
    if (isGameOver || isVictory) return;
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawBackground();
    
    player.update();
    player.draw();
    
    bullets.forEach(b => {
        b.update();
        b.draw();
    });
    
    enemies.forEach(e => {
        e.update();
        e.draw();
    });
    
    particles.forEach(p => {
        p.update();
        p.draw();
    });

    powerups.forEach(p => {
        p.update();
        p.draw();
    });
    
    if (boss && !boss.markedForDeletion) {
        boss.update();
        boss.draw();
    }
    
    if (frames % 60 === 0) {
        spawnEnemy();
    }
    
    checkCollisions();
    
    bullets = bullets.filter(b => !b.markedForDeletion);
    enemies = enemies.filter(e => !e.markedForDeletion);
    particles = particles.filter(p => !p.markedForDeletion);
    powerups = powerups.filter(p => !p.markedForDeletion);
    
    frames++;
    animationId = requestAnimationFrame(animate);
}

restartBtn.addEventListener('click', init);
victoryRestartBtn.addEventListener('click', init);

init();
