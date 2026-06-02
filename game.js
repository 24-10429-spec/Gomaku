/**
 * 오목 듀얼 : 네온 쇼다운
 * Premium 로컬 1:1 2인 대전 전용 Game Engine
 */

class GomokuGame {
    constructor() {
        // 게임 상태 설정
        this.boardSize = 15;
        this.board = Array(this.boardSize).fill(null).map(() => Array(this.boardSize).fill(0));
        this.gameState = 'INTRO'; // INTRO, PLAYING, FINISHED
        
        // 2인 설정 데이터
        this.p1Name = "플레이어 1";
        this.p2Name = "플레이어 2";
        this.p1Avatar = "fa-user-ninja";
        this.p2Avatar = "fa-robot";
        
        this.currentPlayer = 1; // 현재 착수 턴 (1: 플레이어 1 (시안), 2: 플레이어 2 (마젠타))
        
        // 통계 및 기록
        this.moveHistory = []; // 무르기(Undo)용 스택
        this.startTime = null;
        this.timerInterval = null;
        this.totalMoves = 0;

        // 오디오 시스템
        this.audioCtx = null;

        // 파티클 시스템 (승리 축하 폭죽)
        this.canvas = document.getElementById('effects-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.particles = [];
        this.animationFrameId = null;

        // DOM 요소 캐싱
        this.dom = {
            introScreen: document.getElementById('intro-screen'),
            gameScreen: document.getElementById('game-screen'),
            resultScreen: document.getElementById('result-screen'),
            board: document.getElementById('gomoku-board'),
            btnStart: document.getElementById('btn-start'),
            btnHome: document.getElementById('btn-home'),
            btnUndo: document.getElementById('btn-undo'),
            btnRestart: document.getElementById('btn-restart'),
            btnReplay: document.getElementById('btn-replay'),
            btnResultHome: document.getElementById('btn-result-home'),
            turnBadge: document.getElementById('turn-badge'),
            turnText: document.getElementById('turn-text'),
            timer: document.getElementById('game-timer'),
            
            // 인트로 설정 DOM
            p1NameInput: document.getElementById('p1-name-input'),
            p2NameInput: document.getElementById('p2-name-input'),
            p1AvatarSelect: document.getElementById('p1-avatar-select'),
            p2AvatarSelect: document.getElementById('p2-avatar-select'),
            
            // 인게임 플레이어 정보 카드 DOM
            cardPlayer1: document.getElementById('card-player1'),
            cardPlayer2: document.getElementById('card-player2'),
            p1GameName: document.getElementById('p1-game-name'),
            p2GameName: document.getElementById('p2-game-name'),
            p1GameAvatar: document.getElementById('p1-game-avatar'),
            p2GameAvatar: document.getElementById('p2-game-avatar'),
            
            // 결과창 DOM
            resultTitle: document.getElementById('result-title'),
            statTime: document.getElementById('stat-time'),
            statMoves: document.getElementById('stat-moves'),
            statWinnerColor: document.getElementById('stat-winner-color')
        };

        this.initEvents();
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
    }

    // 오디오 시스템 초기화
    initAudio() {
        if (!this.audioCtx) {
            this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
    }

    // 1. 이벤트 리스너 등록
    initEvents() {
        // 플레이어 1 아바타 선택
        const p1AvatarBtns = this.dom.p1AvatarSelect.querySelectorAll('.avatar-btn');
        p1AvatarBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.playClickSound();
                p1AvatarBtns.forEach(b => b.classList.remove('active'));
                const targetBtn = e.currentTarget;
                targetBtn.classList.add('active');
                this.p1Avatar = targetBtn.dataset.icon;
            });
        });

        // 플레이어 2 아바타 선택
        const p2AvatarBtns = this.dom.p2AvatarSelect.querySelectorAll('.avatar-btn');
        p2AvatarBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.playClickSound();
                p2AvatarBtns.forEach(b => b.classList.remove('active'));
                const targetBtn = e.currentTarget;
                targetBtn.classList.add('active');
                this.p2Avatar = targetBtn.dataset.icon;
            });
        });

        // 컨트롤 버튼
        this.dom.btnStart.addEventListener('click', () => {
            this.initAudio();
            this.playClickSound();
            this.startGame();
        });

        this.dom.btnHome.addEventListener('click', () => {
            this.playClickSound();
            this.confirmAndExit();
        });

        this.dom.btnRestart.addEventListener('click', () => {
            this.playClickSound();
            this.resetGame();
        });

        this.dom.btnUndo.addEventListener('click', () => {
            this.playClickSound();
            this.undoMove();
        });

        this.dom.btnReplay.addEventListener('click', () => {
            this.playClickSound();
            this.resetGame();
            this.switchScreen('game');
        });

        this.dom.btnResultHome.addEventListener('click', () => {
            this.playClickSound();
            this.switchScreen('intro');
        });
    }

    // 2. 화면 전환 애니메이션
    switchScreen(screenName) {
        [this.dom.introScreen, this.dom.gameScreen, this.dom.resultScreen].forEach(screen => {
            screen.classList.remove('active');
        });

        setTimeout(() => {
            if (screenName === 'intro') {
                this.gameState = 'INTRO';
                this.dom.introScreen.style.display = 'flex';
                this.dom.gameScreen.style.display = 'none';
                this.dom.resultScreen.style.display = 'none';
                setTimeout(() => this.dom.introScreen.classList.add('active'), 50);
                this.stopParticles();
            } else if (screenName === 'game') {
                this.gameState = 'PLAYING';
                this.dom.introScreen.style.display = 'none';
                this.dom.gameScreen.style.display = 'flex';
                this.dom.resultScreen.style.display = 'none';
                setTimeout(() => this.dom.gameScreen.classList.add('active'), 50);
            } else if (screenName === 'result') {
                this.gameState = 'FINISHED';
                this.dom.resultScreen.style.display = 'flex';
                setTimeout(() => this.dom.resultScreen.classList.add('active'), 50);
            }
        }, 100);
    }

    // 3. 대국 시작
    startGame() {
        this.board = Array(this.boardSize).fill(null).map(() => Array(this.boardSize).fill(0));
        this.moveHistory = [];
        this.totalMoves = 0;
        this.currentPlayer = 1; // 플레이어 1 (시안) 선공

        // 이름 입력 바인딩 (빈 칸일 경우 기본 이름 부여)
        this.p1Name = this.dom.p1NameInput.value.trim() || "플레이어 1";
        this.p2Name = this.dom.p2NameInput.value.trim() || "플레이어 2";

        // 인게임 플레이어 카드 정보 설정 (이름 및 아바타 아이콘 갱신)
        this.dom.p1GameName.textContent = this.p1Name;
        this.dom.p2GameName.textContent = this.p2Name;
        
        this.dom.p1GameAvatar.innerHTML = `<i class="fa-solid ${this.p1Avatar}"></i>`;
        this.dom.p2GameAvatar.innerHTML = `<i class="fa-solid ${this.p2Avatar}"></i>`;

        // 바둑판 그리드 생성
        this.renderBoard();
        this.updateUndoButton();

        // 타이머 리셋
        this.startTime = Date.now();
        this.startTimer();

        // 뷰 전환
        this.switchScreen('game');

        // 상태 패널 동기화
        this.updateStatusPanel();
    }

    // 4. 15x15 바둑판 동적 생성
    renderBoard() {
        this.dom.board.innerHTML = '';
        
        this.dom.board.style.gridTemplateColumns = `repeat(${this.boardSize}, 1fr)`;
        this.dom.board.style.gridTemplateRows = `repeat(${this.boardSize}, 1fr)`;
        
        for (let r = 0; r < this.boardSize; r++) {
            for (let c = 0; c < this.boardSize; c++) {
                const cell = document.createElement('div');
                cell.className = 'board-cell';
                cell.dataset.row = r;
                cell.dataset.col = c;

                // 15x15 전통 화점 배치
                const isStarPoint = (
                    (r === 3 && c === 3) || 
                    (r === 3 && c === 11) || 
                    (r === 7 && c === 7) || 
                    (r === 11 && c === 3) || 
                    (r === 11 && c === 11)
                );
                
                if (isStarPoint) {
                    const dot = document.createElement('div');
                    dot.className = 'board-cell-dot';
                    cell.appendChild(dot);
                }

                // 클릭 및 마우스 호버 리스너
                cell.addEventListener('click', () => this.handleCellClick(r, c));
                cell.addEventListener('mouseenter', () => this.showPreview(cell, r, c));
                cell.addEventListener('mouseleave', () => this.hidePreview(cell));

                this.dom.board.appendChild(cell);
            }
        }
    }

    // 5. 클릭 시 착수 처리 (마우스로 번갈아 가며 플레이)
    handleCellClick(r, c) {
        if (this.board[r][c] !== 0 || this.gameState !== 'PLAYING') return;

        const activePlayer = this.currentPlayer;
        
        // 돌 착수
        this.placeStone(r, c, activePlayer);
        
        // 승리 판정
        const winStones = this.checkWin(r, c, activePlayer);
        if (winStones) {
            this.endGame(activePlayer, winStones);
            return;
        }

        // 보드 만진(무승부) 검사
        if (this.isBoardFull()) {
            this.endGame('draw');
            return;
        }

        // 턴 체인지 (1 -> 2, 2 -> 1)
        this.currentPlayer = activePlayer === 1 ? 2 : 1;
        
        // 상태 패널 및 격자 가이드 조명 갱신
        this.updateStatusPanel();
    }

    // 6. 돌 놓기
    placeStone(r, c, playerNum) {
        this.board[r][c] = playerNum;
        this.totalMoves++;
        
        // 무르기 히스토리 누적
        this.moveHistory.push({ row: r, col: c, player: playerNum });
        this.updateUndoButton();

        // 이전 돌의 라스트 무브 표시 제거
        const lastStones = this.dom.board.querySelectorAll('.board-stone.last-move');
        lastStones.forEach(stone => stone.classList.remove('last-move'));

        // 돌 렌더링
        const cell = this.dom.board.querySelector(`[data-row="${r}"][data-col="${c}"]`);
        if (cell) {
            cell.innerHTML = ''; 
            const stone = document.createElement('div');
            
            // 1번 플레이어는 시안, 2번 플레이어는 마젠타 돌 적용
            const isCyan = (playerNum === 1);
            stone.className = `board-stone ${isCyan ? 'cyan' : 'magenta'} last-move`;
            
            cell.appendChild(stone);
        }

        // 착수 오디오 재생
        this.playStoneSound();
    }

    // 호버 시 현재 턴 플레이어 색상에 맞춘 반투명 가이드돌 렌더링
    showPreview(cell, r, c) {
        if (this.board[r][c] !== 0 || this.gameState !== 'PLAYING') return;

        const previewStone = document.createElement('div');
        previewStone.className = 'board-preview-stone';
        
        if (this.currentPlayer === 1) {
            previewStone.classList.add('cyan');
        } else {
            previewStone.classList.add('magenta');
        }
        
        cell.appendChild(previewStone);
    }

    hidePreview(cell) {
        const preview = cell.querySelector('.board-preview-stone');
        if (preview) {
            cell.removeChild(preview);
        }
    }

    // 7. 턴 스위칭에 따른 상태 패널 및 보드 가이드 업데이트
    updateStatusPanel() {
        const isP1Turn = (this.currentPlayer === 1);
        
        // 1. 턴 배지 텍스트 갱신
        if (isP1Turn) {
            this.dom.turnBadge.classList.remove('ai-turn');
            this.dom.turnText.textContent = `${this.p1Name}의 턴`;
            this.dom.cardPlayer1.classList.add('active');
            this.dom.cardPlayer2.classList.remove('active');
        } else {
            this.dom.turnBadge.classList.add('ai-turn');
            this.dom.turnText.textContent = `${this.p2Name}의 턴`;
            this.dom.cardPlayer1.classList.remove('active');
            this.dom.cardPlayer2.classList.add('active');
        }

        // 2. 15x15 격자 셀들의 마우스 호버 가이드 조명 색상 동적 갱신
        const cells = this.dom.board.querySelectorAll('.board-cell');
        cells.forEach(cell => {
            if (isP1Turn) {
                cell.classList.remove('hover-p2');
            } else {
                cell.classList.add('hover-p2');
            }
        });
    }

    // ==========================================================================
    // 승리 판정 알고리즘
    // ==========================================================================
    checkWin(r, c, player) {
        const directions = [
            { dr: 0, dc: 1 },  // 가로
            { dr: 1, dc: 0 },  // 세로
            { dr: 1, dc: 1 },  // 우하향 대각선
            { dr: 1, dc: -1 }  // 우상향 대각선
        ];

        for (const { dr, dc } of directions) {
            const winStones = [{ row: r, col: c }];

            // 정방향 연속 탐색
            let nr = r + dr;
            let nc = c + dc;
            while (nr >= 0 && nr < this.boardSize && nc >= 0 && nc < this.boardSize && this.board[nr][nc] === player) {
                winStones.push({ row: nr, col: nc });
                nr += dr;
                nc += dc;
            }

            // 역방향 연속 탐색
            nr = r - dr;
            nc = c - dc;
            while (nr >= 0 && nr < this.boardSize && nc >= 0 && nc < this.boardSize && this.board[nr][nc] === player) {
                winStones.push({ row: nr, col: nc });
                nr -= dr;
                nc -= dc;
            }

            // 5개 이상 연속 시 승리
            if (winStones.length >= 5) {
                return winStones;
            }
        }
        return null;
    }

    isBoardFull() {
        return this.board.every(row => row.every(cell => cell !== 0));
    }

    // 8. 대국 종료 처리
    endGame(winner, winStones = null) {
        this.gameState = 'FINISHED';
        this.stopTimer();

        // 5목 승리 돌 반짝임 하이라이트 효과 적용
        if (winStones && winStones.length >= 5) {
            winStones.forEach(pos => {
                const cell = this.dom.board.querySelector(`[data-row="${pos.row}"][data-col="${pos.col}"]`);
                if (cell) {
                    const stone = cell.querySelector('.board-stone');
                    if (stone) {
                        stone.classList.add('win-stone');
                    }
                }
            });
        }

        // 결과 통계 산출
        const elapsed = Math.floor((Date.now() - this.startTime) / 1000);
        const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
        const secs = String(elapsed % 60).padStart(2, '0');
        
        this.dom.statTime.textContent = `${mins}:${secs}`;
        this.dom.statMoves.textContent = `${this.totalMoves}수`;

        const resultCardElement = this.dom.resultTitle.closest('.result-card');

        // 승자 판정 및 다크 네온 연출 다이나믹 로드
        if (winner === 1) {
            this.dom.resultTitle.textContent = `${this.p1Name} 승리!`;
            this.dom.statWinnerColor.textContent = "시안 (선공)";
            this.dom.statWinnerColor.style.color = "var(--color-cyan)";
            resultCardElement.classList.remove('loser'); // 시안 글로우 테마
            this.playWinSound();
            this.startParticles(); // 축하 폭죽 가동
        } else if (winner === 2) {
            this.dom.resultTitle.textContent = `${this.p2Name} 승리!`;
            this.dom.statWinnerColor.textContent = "마젠타 (후공)";
            this.dom.statWinnerColor.style.color = "var(--color-magenta)";
            resultCardElement.classList.add('loser'); // 마젠타 글로우 테마 재활용
            this.playWinSound(); // 플레이어2도 플레이어이므로 승리 사운드 가동
            this.startParticles();
        } else {
            // 무승부
            this.dom.resultTitle.textContent = "무승부 대국";
            this.dom.statWinnerColor.textContent = "없음";
            this.dom.statWinnerColor.style.color = "var(--text-muted)";
            resultCardElement.classList.remove('loser');
            this.playClickSound();
        }

        // 보드를 잠깐 관찰하도록 1.5초 뒤 결과 모달 출력
        setTimeout(() => {
            this.switchScreen('result');
        }, 1500);
    }

    // 9. 1수 단위 무르기 (Undo) 기능 구현 (2인 교대용 최적화)
    undoMove() {
        if (this.moveHistory.length < 1 || this.gameState !== 'PLAYING') return;

        // 마지막 둔 단 1수 롤백
        const lastMove = this.moveHistory.pop();
        if (lastMove) {
            const { row, col, player } = lastMove;
            this.board[row][col] = 0;
            this.totalMoves--;

            const cell = this.dom.board.querySelector(`[data-row="${row}"][data-col="${col}"]`);
            if (cell) {
                cell.innerHTML = '';
            }

            // 턴을 무른 사람에게 돌려줌
            this.currentPlayer = player;
        }

        // 마지막 오목돌 표시 업데이트
        if (this.moveHistory.length > 0) {
            const prevMove = this.moveHistory[this.moveHistory.length - 1];
            const cell = this.dom.board.querySelector(`[data-row="${prevMove.row}"][data-col="${prevMove.col}"]`);
            if (cell) {
                const stone = cell.querySelector('.board-stone');
                if (stone) {
                    stone.classList.add('last-move');
                }
            }
        }

        this.updateStatusPanel();
        this.updateUndoButton();
    }

    // 1수 이상 놓였으면 언제든 무르기 가능
    updateUndoButton() {
        if (this.moveHistory.length >= 1) {
            this.dom.btnUndo.disabled = false;
        } else {
            this.dom.btnUndo.disabled = true;
        }
    }

    resetGame() {
        this.stopParticles();
        this.startGame();
    }

    confirmAndExit() {
        if (confirm("게임을 종료하고 메인 화면으로 돌아가시겠습니까? 현재까지의 대국 상황이 모두 유실됩니다.")) {
            this.stopTimer();
            this.stopParticles();
            this.switchScreen('intro');
        }
    }

    // 10. 타이머
    startTimer() {
        this.stopTimer();
        this.dom.timer.textContent = "00:00";
        
        this.timerInterval = setInterval(() => {
            const elapsed = Math.floor((Date.now() - this.startTime) / 1000);
            const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
            const secs = String(elapsed % 60).padStart(2, '0');
            this.dom.timer.textContent = `${mins}:${secs}`;
        }, 1000);
    }

    stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
    }

    // ==========================================================================
    // WEB AUDIO API 신디사이저 효과음 기능
    // ==========================================================================
    playClickSound() {
        this.initAudio();
        if (!this.audioCtx) return;

        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(600, this.audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(150, this.audioCtx.currentTime + 0.1);
        
        gain.gain.setValueAtTime(0.15, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.15);
        
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        
        osc.start();
        osc.stop(this.audioCtx.currentTime + 0.15);
    }

    playStoneSound() {
        this.initAudio();
        if (!this.audioCtx) return;

        const now = this.audioCtx.currentTime;
        
        // 맑은 돌 타격음
        const osc = this.audioCtx.createOscillator();
        const oscGain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(920, now); 
        osc.frequency.exponentialRampToValueAtTime(350, now + 0.08);
        
        oscGain.gain.setValueAtTime(0.3, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

        // 나무 바둑판 공명음
        const woodOsc = this.audioCtx.createOscillator();
        const woodGain = this.audioCtx.createGain();
        woodOsc.type = 'triangle';
        woodOsc.frequency.setValueAtTime(140, now);
        woodOsc.frequency.exponentialRampToValueAtTime(80, now + 0.15);

        woodGain.gain.setValueAtTime(0.2, now);
        woodGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

        osc.connect(oscGain);
        oscGain.connect(this.audioCtx.destination);
        
        woodOsc.connect(woodGain);
        woodGain.connect(this.audioCtx.destination);

        osc.start(now);
        osc.stop(now + 0.1);
        
        woodOsc.start(now);
        woodOsc.stop(now + 0.2);
    }

    playWinSound() {
        this.initAudio();
        if (!this.audioCtx) return;

        const now = this.audioCtx.currentTime;
        const notes = [523.25, 659.25, 783.99, 1046.50]; 
        
        notes.forEach((freq, idx) => {
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            const playTime = now + idx * 0.12;

            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, playTime);
            
            gain.gain.setValueAtTime(0.12, playTime);
            gain.gain.exponentialRampToValueAtTime(0.001, playTime + 0.4);

            const lfo = this.audioCtx.createOscillator();
            const lfoGain = this.audioCtx.createGain();
            lfo.frequency.setValueAtTime(12, playTime);
            lfoGain.gain.setValueAtTime(10, playTime);
            
            lfo.connect(lfoGain);
            lfoGain.connect(osc.frequency);

            osc.connect(gain);
            gain.connect(this.audioCtx.destination);

            lfo.start(playTime);
            osc.start(playTime);
            
            lfo.stop(playTime + 0.4);
            osc.stop(playTime + 0.4);
        });
    }

    playLoseSound() {
        this.initAudio();
        if (!this.audioCtx) return;

        const now = this.audioCtx.currentTime;
        const notes = [392.00, 311.13, 261.63, 196.00]; 
        
        notes.forEach((freq, idx) => {
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            const playTime = now + idx * 0.18;

            osc.type = 'sawtooth'; 
            osc.frequency.setValueAtTime(freq, playTime);
            
            const filter = this.audioCtx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(800, playTime);

            gain.gain.setValueAtTime(0.1, playTime);
            gain.gain.exponentialRampToValueAtTime(0.001, playTime + 0.5);

            osc.connect(filter);
            filter.connect(gain);
            gain.connect(this.audioCtx.destination);

            osc.start(playTime);
            osc.stop(playTime + 0.55);
        });
    }

    // ==========================================================================
    // HTML5 CANVAS 파티클 (승리 축하 폭죽) 애니메이션
    // ==========================================================================
    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    startParticles() {
        this.canvas.style.display = 'block';
        this.particles = [];
        this.animateParticles();
        
        let count = 0;
        const interval = setInterval(() => {
            if (this.gameState !== 'FINISHED' || count > 8) {
                clearInterval(interval);
                return;
            }
            this.createFirework(
                Math.random() * this.canvas.width,
                Math.random() * (this.canvas.height * 0.6) + this.canvas.height * 0.1
            );
            count++;
        }, 220);
    }

    createFirework(x, y) {
        const colors = ['#00f0ff', '#ff007f', '#ffbd39', '#a6ffff', '#ffecff'];
        const particleCount = 45;
        
        for (let i = 0; i < particleCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 6 + 2;
            
            this.particles.push({
                x: x,
                y: y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 1.5,
                color: colors[Math.floor(Math.random() * colors.length)],
                size: Math.random() * 3 + 2,
                alpha: 1,
                decay: Math.random() * 0.015 + 0.01
            });
        }
    }

    animateParticles() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.08; 
            p.alpha -= p.decay;

            if (p.alpha <= 0) {
                this.particles.splice(i, 1);
                continue;
            }

            this.ctx.save();
            this.ctx.globalAlpha = p.alpha;
            this.ctx.shadowBlur = 10;
            this.ctx.shadowColor = p.color;
            this.ctx.fillStyle = p.color;
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.restore();
        }

        if (this.particles.length > 0) {
            this.animationFrameId = requestAnimationFrame(() => this.animateParticles());
        } else {
            this.canvas.style.display = 'none';
        }
    }

    stopParticles() {
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
        this.particles = [];
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.canvas.style.display = 'none';
    }
}

// 브라우저 돔 로딩 후 자동 실행
document.addEventListener('DOMContentLoaded', () => {
    window.gomokuGame = new GomokuGame();
});
