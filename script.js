// ============================================
// CONFIGURACIÓN - DETECCIÓN DE MANOS CON MEDIAPIPE
// ============================================
let hands, camera;
let currentPrediction = "centro";
let handPosition = { x: 0.5 }; // Posición normalizada de la mano (0 a 1)

// Variables del juego
let canvas, ctx;
let gameRunning = false;
let score = 0;
let speed = 2;
let lives = 3;
let speedIncreaseInterval = null; // Intervalo para aumentar velocidad


// Sistema de carriles
let currentLane = 1; // 0 = izquierda, 1 = centro, 2 = derecha
let previousPrediction = "centro";
let lanePositions = []; // Se calculará en initCanvas

// Carro
let car = {
    x: 0,
    y: 0,
    width: 40,
    height: 60,
    color: '#00f3ff',
    targetX: 0 // Posición objetivo para animación suave
};

// Obstáculos
let obstacles = [];
let obstacleSpeed = 2.5; // Velocidad reducida

// Carretera
let roadLines = [];
let roadSpeed = 4; // Velocidad reducida

// ============================================
// NAVEGACIÓN
// ============================================
function navigateTo(sectionId) {
    document.querySelectorAll('.section').forEach(section => {
        section.classList.remove('active');
    });
    document.getElementById(sectionId).classList.add('active');
    
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
    });
    document.querySelector(`a[href="#${sectionId}"]`).classList.add('active');
}

document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();
        const sectionId = link.getAttribute('href').substring(1);
        navigateTo(sectionId);
    });
});

// ============================================
// MEDIAPIPE - DETECCIÓN DE MANOS
// ============================================
function onResults(results) {
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        // Obtener la primera mano detectada
        const hand = results.multiHandLandmarks[0];
        
        // Usar el centro de la palma
        const palmCenter = hand[9]; // Centro de la palma
        
        // INVERTIR la posición X para que coincida con el espejo de la cámara
        // (1 - palmCenter.x) invierte la dirección
        handPosition.x = 1 - palmCenter.x;
        
        // Determinar dirección basada en la posición
        if (handPosition.x < 0.35) {
            currentPrediction = "izquierda";
        } else if (handPosition.x > 0.65) {
            currentPrediction = "derecha";
        } else {
            currentPrediction = "centro";
        }
        
        // Actualizar UI
        const percentage = Math.round(handPosition.x * 100);
        document.getElementById("predictionLabel").textContent = 
            `Detectado: ${currentPrediction.toUpperCase()} (Pos: ${percentage}%)`;
    } else {
        // Si no se detecta mano, mantener la última predicción
        // NO cambiar currentPrediction, solo actualizar el mensaje
        document.getElementById("predictionLabel").textContent = "No se detecta mano - Manteniendo posición";
    }
}

async function initHandDetection() {
    try {
        // Verificar que MediaPipe esté cargado
        if (typeof window.Hands === 'undefined') {
            throw new Error("MediaPipe Hands no está cargado");
        }
        
        // Inicializar MediaPipe Hands
        hands = new window.Hands({
            locateFile: (file) => {
                return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
            }
        });
        
        hands.setOptions({
            maxNumHands: 1,
            modelComplexity: 1,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });
        
        hands.onResults(onResults);
        
        return true;
    } catch (error) {
        console.error("Error al inicializar detección de manos:", error);
        return false;
    }
}

// ============================================
// CÁMARA WEB
// ============================================
async function setupWebcam() {
    try {
        // Verificar que Camera esté disponible
        if (typeof window.Camera === 'undefined') {
            throw new Error("MediaPipe Camera no está cargado");
        }
        
        const videoElement = document.getElementById("webcam");
        
        camera = new window.Camera(videoElement, {
            onFrame: async () => {
                await hands.send({ image: videoElement });
            },
            width: 320,
            height: 240
        });
        
        await camera.start();
        videoElement.style.display = "block";
        
        return true;
    } catch (error) {
        console.error("Error en setupWebcam:", error);
        throw error;
    }
}

// ============================================
// CONTROLES DE CÁMARA Y JUEGO
// ============================================
function initControls() {
    document.getElementById("startCamera").addEventListener("click", async () => {
        document.getElementById("status").textContent = "Cargando detección de manos...";
        
        const handsLoaded = await initHandDetection();
        if (!handsLoaded) {
            document.getElementById("status").textContent = "Error al cargar detección";
            return;
        }
        
        document.getElementById("status").textContent = "Iniciando cámara...";
        
        try {
            await setupWebcam();
            document.getElementById("status").textContent = "✅ Cámara activa";
            document.getElementById("startCamera").disabled = true;
            document.getElementById("startGame").disabled = false;
        } catch (error) {
            console.error("Error al iniciar cámara:", error);
            document.getElementById("status").textContent = "❌ Error en cámara";
            alert("No se pudo acceder a la cámara. Verifica los permisos.");
        }
    });

    document.getElementById("startGame").addEventListener("click", () => {
        if (!gameRunning) {
            startGame();
        }
    });
}

// ============================================
// INICIALIZACIÓN DEL CANVAS
// ============================================
function initCanvas() {
    canvas = document.getElementById("gameCanvas");
    ctx = canvas.getContext("2d");
    canvas.width = 400;
    canvas.height = 600;
    
    // Calcular posiciones de los 3 carriles
    const roadWidth = canvas.width - 100; // Ancho de la carretera (sin bordes)
    const laneWidth = roadWidth / 3;
    
    lanePositions = [
        50 + laneWidth / 2 - car.width / 2,        // Carril izquierdo
        50 + laneWidth * 1.5 - car.width / 2,      // Carril centro
        50 + laneWidth * 2.5 - car.width / 2       // Carril derecho
    ];
    
    // Iniciar en el carril del centro
    currentLane = 1;
    car.x = lanePositions[currentLane];
    car.targetX = car.x;
    car.y = canvas.height - car.height - 20;
    
    // Inicializar líneas de carretera
    for (let i = 0; i < 10; i++) {
        roadLines.push({
            y: i * 80
        });
    }
}

// ============================================
// JUEGO
// ============================================
function startGame() {
    gameRunning = true;
    score = 0;
    speed = 2;
    lives = 3;
    obstacles = [];
    obstacleSpeed = 2.5;
    roadSpeed = 4;
    
    // Reiniciar posición del carro al centro
    currentLane = 1;
    car.x = lanePositions[currentLane];
    car.targetX = car.x;
    previousPrediction = "centro";
    
    // Limpiar intervalo anterior si existe
    if (speedIncreaseInterval) {
        clearInterval(speedIncreaseInterval);
    }
    
    // Aumentar velocidad cada minuto (60000 ms)
    speedIncreaseInterval = setInterval(() => {
        if (gameRunning) {
            obstacleSpeed += 0.5; // Aumentar velocidad de obstáculos
            roadSpeed += 0.8; // Aumentar velocidad de carretera
            console.log(`Velocidad aumentada! Obstáculos: ${obstacleSpeed}, Carretera: ${roadSpeed}`);
        }
    }, 60000); // 60000 ms = 1 minuto
    
    updateStats();
    document.getElementById("startGame").textContent = "🎮 Jugando...";
    document.getElementById("startGame").disabled = true;
    
    gameLoop();
}

function gameLoop() {
    if (!gameRunning) return;
    
    update();
    draw();
    
    requestAnimationFrame(gameLoop);
}

function update() {
    // Cambiar de carril según predicción (solo cuando cambia la predicción)
    const pred = currentPrediction.toLowerCase();
    
    if (pred !== previousPrediction) {
        if (pred.includes("izquierda") || pred.includes("left")) {
            currentLane = 0; // Carril izquierdo
        } else if (pred.includes("derecha") || pred.includes("right")) {
            currentLane = 2; // Carril derecho
        } else if (pred.includes("centro") || pred.includes("center")) {
            currentLane = 1; // Carril centro
        }
        
        // Actualizar posición objetivo
        car.targetX = lanePositions[currentLane];
        previousPrediction = pred;
    }
    
    // Mover el carro suavemente hacia la posición objetivo
    const moveSpeed = 15; // Velocidad de transición entre carriles
    if (Math.abs(car.x - car.targetX) > 1) {
        if (car.x < car.targetX) {
            car.x += Math.min(moveSpeed, car.targetX - car.x);
        } else {
            car.x -= Math.min(moveSpeed, car.x - car.targetX);
        }
    } else {
        car.x = car.targetX; // Snap a la posición exacta
    }
    
    // Mover líneas de carretera
    roadLines.forEach(line => {
        line.y += roadSpeed;
        if (line.y > canvas.height) {
            line.y = -20;
        }
    });
    
    // Generar obstáculos alineados con los carriles
    if (Math.random() < 0.008) {
        const lane = Math.floor(Math.random() * 3);
        obstacles.push({
            x: lanePositions[lane],
            y: -50,
            width: 40,
            height: 60,
            lane: lane
        });
    }
    
    // Mover obstáculos
    obstacles.forEach((obs, index) => {
        obs.y += obstacleSpeed;
        
        // Eliminar obstáculos fuera de pantalla
        if (obs.y > canvas.height) {
            obstacles.splice(index, 1);
            score += 10;
        }
        
        // Detectar colisión
        if (checkCollision(car, obs)) {
            obstacles.splice(index, 1);
            lives--;
            
            if (lives <= 0) {
                gameOver();
            }
        }
    });
    
    updateStats();
}

function draw() {
    // Fondo
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Bordes de carretera
    ctx.fillStyle = '#333';
    ctx.fillRect(0, 0, 50, canvas.height);
    ctx.fillRect(canvas.width - 50, 0, 50, canvas.height);
    
    // Líneas de carretera
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.setLineDash([20, 20]);
    
    roadLines.forEach(line => {
        ctx.beginPath();
        ctx.moveTo(canvas.width / 2, line.y);
        ctx.lineTo(canvas.width / 2, line.y + 40);
        ctx.stroke();
    });
    
    ctx.setLineDash([]);
    
    // Carro del jugador
    ctx.fillStyle = car.color;
    ctx.shadowBlur = 20;
    ctx.shadowColor = car.color;
    ctx.fillRect(car.x, car.y, car.width, car.height);
    
    // Detalles del carro
    ctx.fillStyle = '#fff';
    ctx.fillRect(car.x + 5, car.y + 10, 10, 15);
    ctx.fillRect(car.x + 25, car.y + 10, 10, 15);
    
    ctx.shadowBlur = 0;
    
    // Obstáculos
    obstacles.forEach(obs => {
        ctx.fillStyle = '#ff006e';
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#ff006e';
        ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
        
        ctx.fillStyle = '#fff';
        ctx.fillRect(obs.x + 5, obs.y + 10, 10, 15);
        ctx.fillRect(obs.x + 25, obs.y + 10, 10, 15);
    });
    
    ctx.shadowBlur = 0;
}

function checkCollision(rect1, rect2) {
    return rect1.x < rect2.x + rect2.width &&
           rect1.x + rect1.width > rect2.x &&
           rect1.y < rect2.y + rect2.height &&
           rect1.y + rect1.height > rect2.y;
}

function updateStats() {
    document.getElementById("score").textContent = score;
    document.getElementById("speed").textContent = Math.floor(obstacleSpeed * 10);
    
    let heartsDisplay = "";
    for (let i = 0; i < lives; i++) {
        heartsDisplay += "❤️";
    }
    for (let i = lives; i < 3; i++) {
        heartsDisplay += "🖤";
    }
    document.getElementById("lives").textContent = heartsDisplay;
}

function gameOver() {
    gameRunning = false;
    
    // Detener el intervalo de aumento de velocidad
    if (speedIncreaseInterval) {
        clearInterval(speedIncreaseInterval);
        speedIncreaseInterval = null;
    }
    
    // Animación de Game Over
    let opacity = 0;
    let scale = 0.5;
    
    function animateGameOver() {
        // Fondo oscuro con fade in
        ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(opacity, 0.9)})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        if (opacity < 1) {
            opacity += 0.02;
            scale += 0.01;
            
            // Texto GAME OVER con animación de escala
            ctx.save();
            ctx.translate(canvas.width / 2, canvas.height / 2 - 40);
            ctx.scale(scale, scale);
            
            // Efecto de brillo
            ctx.shadowBlur = 30;
            ctx.shadowColor = '#ff006e';
            ctx.fillStyle = '#ff006e';
            ctx.font = 'bold 40px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('GAME OVER', 0, 0);
            
            ctx.restore();
            
            requestAnimationFrame(animateGameOver);
        } else {
            // Animación completa, mostrar resultado final
            ctx.fillStyle = 'rgba(0, 0, 0, 0.9)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            
            // GAME OVER
            ctx.shadowBlur = 30;
            ctx.shadowColor = '#ff006e';
            ctx.fillStyle = '#ff006e';
            ctx.font = 'bold 40px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('GAME OVER', canvas.width / 2, canvas.height / 2 - 60);
            
            // Puntuación
            ctx.shadowBlur = 20;
            ctx.shadowColor = '#00f3ff';
            ctx.fillStyle = '#00f3ff';
            ctx.font = 'bold 28px Arial';
            ctx.fillText(`Puntuación Final: ${score}`, canvas.width / 2, canvas.height / 2);
            
            // Mensaje adicional
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#fff';
            ctx.font = '18px Arial';
            ctx.fillText('Presiona "Jugar de Nuevo" para reintentar', canvas.width / 2, canvas.height / 2 + 50);
            
            // Habilitar botón
            document.getElementById("startGame").textContent = "🔄 Jugar de Nuevo";
            document.getElementById("startGame").disabled = false;
        }
    }
    
    animateGameOver();
}
// ============================================
// INICIALIZACIÓN
// ============================================
window.addEventListener('load', () => {
    initCanvas();
    initControls();
});
