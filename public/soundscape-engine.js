// Original procedural synthesizers adapted from owner ST-ambient-soundscape @ 63a08a8ead2b70d41d1943f5df5ab42131dea6bf
let masterVolume=.22;
    let audioCtx = null;
    let masterGain = null;
    let sharedNoiseBuffer = null;

    function initAudioEngine() {
        if (audioCtx) {
            // Unlock is explicitly controlled by the native mixer.
            return;
        }
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContextClass();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = masterVolume;
        const limiter=audioCtx.createDynamicsCompressor();limiter.threshold.value=-12;limiter.ratio.value=6;masterGain.connect(limiter);limiter.connect(audioCtx.destination);

        const bufferSize = audioCtx.sampleRate * 5;
        sharedNoiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const output = sharedNoiseBuffer.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
            b6 = white * 0.115926;
        }
    }

    const activeChannels = {};


    function stopChannel(id, immediate=false) {
        const ch = activeChannels[id];
        if (!ch) return;
        delete activeChannels[id];
        try {
            if(ch.interval)clearInterval(ch.interval);
            if(immediate){try{ch.cleanup()}finally{ch.gain.disconnect()}return}
            const now = audioCtx.currentTime;
            ch.gain.gain.cancelScheduledValues(now);
            ch.gain.gain.setValueAtTime(ch.gain.gain.value, now);
            ch.gain.gain.linearRampToValueAtTime(0.0001, now + 0.6);
            if (ch.interval) clearInterval(ch.interval);
            setTimeout(() => {
                try { ch.cleanup(); } catch (e) {} finally {try{ch.gain.disconnect()}catch{}}
            }, 650);
        } catch (e) {}
    }

    // 1. 🌧️ ДОЖДЬ И ДАЛЁКИЙ ГРОМ
    function startRainSound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(0.65, audioCtx.currentTime + 1.0);
        chGain.connect(masterGain);

        const noise = audioCtx.createBufferSource();
        noise.buffer = sharedNoiseBuffer;
        noise.loop = true;

        const filter = audioCtx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1100;
        filter.Q.value = 0.45;

        noise.connect(filter);
        filter.connect(chGain);
        noise.start();

        const interval = setInterval(() => {
            if (!activeChannels.rain || Math.random() > 0.25) return;
            const tNow = audioCtx.currentTime;
            const thunderSrc = audioCtx.createBufferSource();
            thunderSrc.buffer = sharedNoiseBuffer;
            thunderSrc.loop = true;

            const tFilter = audioCtx.createBiquadFilter();
            tFilter.type = 'lowpass';
            tFilter.frequency.setValueAtTime(140, tNow);
            tFilter.frequency.exponentialRampToValueAtTime(45, tNow + 3.5);

            const tGain = audioCtx.createGain();
            tGain.gain.setValueAtTime(0.001, tNow);
            tGain.gain.linearRampToValueAtTime(0.45, tNow + 0.4);
            tGain.gain.exponentialRampToValueAtTime(0.001, tNow + 4.0);

            thunderSrc.connect(tFilter);
            tFilter.connect(tGain);
            tGain.connect(chGain);
            thunderSrc.start(tNow);
            thunderSrc.stop(tNow + 4.2);
        }, 7000);

        activeChannels.rain = {
            gain: chGain,
            interval,
            cleanup: () => { noise.stop(); chGain.disconnect(); }
        };
    }

    // 2. 🔥 ТРЕСКУЧИЙ КОСТЁР / КАМИН
    function startFireSound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(0.85, audioCtx.currentTime + 0.8);
        chGain.connect(masterGain);

        const rumble = audioCtx.createBufferSource();
        rumble.buffer = sharedNoiseBuffer;
        rumble.loop = true;

        const rFilter = audioCtx.createBiquadFilter();
        rFilter.type = 'lowpass';
        rFilter.frequency.value = 140;

        const rGain = audioCtx.createGain();
        rGain.gain.value = 0.45;

        rumble.connect(rFilter);
        rFilter.connect(rGain);
        rGain.connect(chGain);
        rumble.start();

        function triggerCrackle(isBigSnap) {
            if (!activeChannels.fire) return;
            const tNow = audioCtx.currentTime + Math.random() * 0.08;
            const pop = audioCtx.createBufferSource();
            pop.buffer = sharedNoiseBuffer;

            const pFilter = audioCtx.createBiquadFilter();
            pFilter.type = 'bandpass';
            pFilter.frequency.value = isBigSnap ? (1200 + Math.random() * 1300) : (2800 + Math.random() * 2700);
            pFilter.Q.value = isBigSnap ? 2.2 : 4.5;

            const pGain = audioCtx.createGain();
            const amp = isBigSnap ? (0.45 + Math.random() * 0.45) : (0.18 + Math.random() * 0.28);
            const dur = isBigSnap ? 0.045 : 0.022;

            pGain.gain.setValueAtTime(0.001, tNow);
            pGain.gain.linearRampToValueAtTime(amp, tNow + 0.003);
            pGain.gain.exponentialRampToValueAtTime(0.001, tNow + dur);

            pop.connect(pFilter);
            pFilter.connect(pGain);
            pGain.connect(chGain);
            pop.start(tNow, Math.random() * 3, dur + 0.01);
        }

        const interval = setInterval(() => {
            if (!activeChannels.fire) return;
            const sparks = Math.floor(Math.random() * 3) + 1;
            for (let i = 0; i < sparks; i++) {
                if (Math.random() < 0.75) triggerCrackle(false);
            }
            if (Math.random() < 0.35) triggerCrackle(true);
        }, 95);

        activeChannels.fire = {
            gain: chGain,
            interval,
            cleanup: () => { rumble.stop(); chGain.disconnect(); }
        };
    }

    // 3. 🌬️ НОЧНОЙ ВЕТЕР / ВЬЮГА
    function startWindSound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(0.55, audioCtx.currentTime + 1.2);
        chGain.connect(masterGain);

        const wind = audioCtx.createBufferSource();
        wind.buffer = sharedNoiseBuffer;
        wind.loop = true;

        const wFilter = audioCtx.createBiquadFilter();
        wFilter.type = 'bandpass';
        wFilter.frequency.value = 380;
        wFilter.Q.value = 4.5;

        const lfo = audioCtx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.14;
        const lfoGain = audioCtx.createGain();
        lfoGain.gain.value = 220;

        lfo.connect(lfoGain);
        lfoGain.connect(wFilter.frequency);

        wind.connect(wFilter);
        wFilter.connect(chGain);
        wind.start();
        lfo.start();

        activeChannels.wind = {
            gain: chGain,
            cleanup: () => { wind.stop(); lfo.stop(); chGain.disconnect(); }
        };
    }

    // 4. 💿 КРУТЯЩАЯСЯ ВИНИЛОВАЯ ПЛАСТИНКА
    function startVinylSound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(0.75, audioCtx.currentTime + 0.8);
        chGain.connect(masterGain);

        const groove = audioCtx.createBufferSource();
        groove.buffer = sharedNoiseBuffer;
        groove.loop = true;

        const grooveFilter = audioCtx.createBiquadFilter();
        grooveFilter.type = 'bandpass';
        grooveFilter.frequency.value = 1400;
        grooveFilter.Q.value = 0.7;

        const grooveGain = audioCtx.createGain();
        grooveGain.gain.value = 0.16;

        const wowLfo = audioCtx.createOscillator();
        wowLfo.type = 'sine';
        wowLfo.frequency.value = 0.55;
        const wowGain = audioCtx.createGain();
        wowGain.gain.value = 0.05;
        wowLfo.connect(wowGain);
        wowGain.connect(grooveGain.gain);

        groove.connect(grooveFilter);
        grooveFilter.connect(grooveGain);
        grooveGain.connect(chGain);
        groove.start();
        wowLfo.start();

        const interval = setInterval(() => {
            if (!activeChannels.vinyl) return;
            const clicks = Math.random() < 0.35 ? 2 : 1;
            for (let i = 0; i < clicks; i++) {
                if (Math.random() > 0.7) continue;
                const tNow = audioCtx.currentTime + Math.random() * 0.06;
                const dust = audioCtx.createBufferSource();
                dust.buffer = sharedNoiseBuffer;

                const dFilter = audioCtx.createBiquadFilter();
                dFilter.type = 'bandpass';
                dFilter.frequency.value = 2400 + Math.random() * 3200;
                dFilter.Q.value = 3.0;

                const dGain = audioCtx.createGain();
                const vol = 0.12 + Math.random() * 0.22;
                dGain.gain.setValueAtTime(vol, tNow);
                dGain.gain.exponentialRampToValueAtTime(0.001, tNow + 0.014);

                dust.connect(dFilter);
                dFilter.connect(dGain);
                dGain.connect(chGain);
                dust.start(tNow, Math.random() * 3, 0.018);
            }
        }, 90);

        activeChannels.vinyl = {
            gain: chGain,
            interval,
            cleanup: () => { groove.stop(); wowLfo.stop(); chGain.disconnect(); }
        };
    }

    // 5. 🌌 МИСТИЧЕСКИЙ ДАРК-ЭМБИЕНТ
    function startDroneSound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(0.5, audioCtx.currentTime + 2.0);
        chGain.connect(masterGain);

        const dFilter = audioCtx.createBiquadFilter();
        dFilter.type = 'lowpass';
        dFilter.frequency.value = 260;
        dFilter.connect(chGain);

        const lfo = audioCtx.createOscillator();
        lfo.frequency.value = 0.08;
        const lfoGain = audioCtx.createGain();
        lfoGain.gain.value = 110;
        lfo.connect(lfoGain);
        lfoGain.connect(dFilter.frequency);
        lfo.start();

        const freqs = [55, 55.4, 82.41, 110.2];
        const oscs = freqs.map((f, i) => {
            const osc = audioCtx.createOscillator();
            osc.type = i < 2 ? 'sawtooth' : 'triangle';
            osc.frequency.value = f;
            const g = audioCtx.createGain();
            g.gain.value = 0.06;
            osc.connect(g);
            g.connect(dFilter);
            osc.start();
            return osc;
        });

        activeChannels.drone = {
            gain: chGain,
            cleanup: () => { oscs.forEach(o => o.stop()); lfo.stop(); chGain.disconnect(); }
        };
    }

    // 6. 💓 ОТЧЁТЛИВЫЙ СТУК СЕРДЦА (ПУЛЬС)
    function startHeartSound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(1.0, audioCtx.currentTime + 0.3);
        chGain.connect(masterGain);

        function beat(delay, startFreq, endFreq, strength) {
            if (!activeChannels.heart) return;
            const t = audioCtx.currentTime + delay;

            const osc = audioCtx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(startFreq, t);
            osc.frequency.exponentialRampToValueAtTime(endFreq, t + 0.16);

            const filter = audioCtx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(220, t);
            filter.frequency.exponentialRampToValueAtTime(65, t + 0.16);

            const g = audioCtx.createGain();
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(strength, t + 0.02);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);

            osc.connect(filter);
            filter.connect(g);
            g.connect(chGain);
            osc.start(t);
            osc.stop(t + 0.21);
        }

        function triggerHeartbeatCycle() {
            beat(0.02, 130, 48, 0.95);
            beat(0.28, 115, 42, 0.65);
        }

        triggerHeartbeatCycle();
        const interval = setInterval(triggerHeartbeatCycle, 1050);

        activeChannels.heart = {
            gain: chGain,
            interval,
            cleanup: () => { chGain.disconnect(); }
        };
    }

    // 7. 🦗 НОЧНОЙ ЛЕС / СВЕРЧКИ
    function startCricketsSound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(0.55, audioCtx.currentTime + 1.0);
        chGain.connect(masterGain);

        function chirp(baseFreq, delay) {
            if (!activeChannels.crickets) return;
            const start = audioCtx.currentTime + delay;
            // Трель сверчка состоит из 4 коротких звонких импульсов
            for (let p = 0; p < 4; p++) {
                const t = start + p * 0.042;
                const osc = audioCtx.createOscillator();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(baseFreq, t);

                const g = audioCtx.createGain();
                g.gain.setValueAtTime(0.001, t);
                g.gain.linearRampToValueAtTime(0.11, t + 0.01);
                g.gain.exponentialRampToValueAtTime(0.001, t + 0.032);

                osc.connect(g);
                g.connect(chGain);
                osc.start(t);
                osc.stop(t + 0.035);
            }
        }

        const interval = setInterval(() => {
            if (!activeChannels.crickets) return;
            // Два-три сверчка на чуть разных частотах (ближе и дальше)
            chirp(4350, 0);
            if (Math.random() < 0.75) chirp(4620, 0.22 + Math.random() * 0.15);
            if (Math.random() < 0.5) chirp(4180, 0.45 + Math.random() * 0.2);
        }, 780);

        activeChannels.crickets = {
            gain: chGain,
            interval,
            cleanup: () => { chGain.disconnect(); }
        };
    }

    // 8. 🌊 МОРСКОЙ ПРИБОЙ / ОКЕАНСКИЕ ВОЛНЫ
    function startOceanSound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(0.65, audioCtx.currentTime + 1.5);
        chGain.connect(masterGain);

        const waveNoise = audioCtx.createBufferSource();
        waveNoise.buffer = sharedNoiseBuffer;
        waveNoise.loop = true;

        const wFilter = audioCtx.createBiquadFilter();
        wFilter.type = 'lowpass';
        wFilter.frequency.value = 480;

        const waveGain = audioCtx.createGain();
        waveGain.gain.value = 0.45;

        // Медленный накат и откат морской волны (период ~9 секунд)
        const lfo = audioCtx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.11;

        const lfoFilterGain = audioCtx.createGain();
        lfoFilterGain.gain.value = 360;
        lfo.connect(lfoFilterGain);
        lfoFilterGain.connect(wFilter.frequency);

        const lfoAmpGain = audioCtx.createGain();
        lfoAmpGain.gain.value = 0.30;
        lfo.connect(lfoAmpGain);
        lfoAmpGain.connect(waveGain.gain);

        waveNoise.connect(wFilter);
        wFilter.connect(waveGain);
        waveGain.connect(chGain);
        waveNoise.start();
        lfo.start();

        activeChannels.ocean = {
            gain: chGain,
            cleanup: () => { waveNoise.stop(); lfo.stop(); chGain.disconnect(); }
        };
    }

    // 9. 🕰️ СТАРИННЫЕ МАЯТНИКОВЫЕ ЧАСЫ (ТИК-ТАК)
    function startClockSound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(0.8, audioCtx.currentTime + 0.4);
        chGain.connect(masterGain);

        let isTick = true;

        function tickTock() {
            if (!activeChannels.clock) return;
            const t = audioCtx.currentTime;

            // Короткий щелчок анкерного механизма + деревянный резонанс корпуса
            const osc = audioCtx.createOscillator();
            osc.type = 'triangle';
            const freq = isTick ? 920 : 680; // "Тик" чуть выше, "Так" чуть глубже
            osc.frequency.setValueAtTime(freq, t);
            osc.frequency.exponentialRampToValueAtTime(180, t + 0.028);

            const g = audioCtx.createGain();
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(isTick ? 0.35 : 0.26, t + 0.002);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

            osc.connect(g);
            g.connect(chGain);
            osc.start(t);
            osc.stop(t + 0.04);

            isTick = !isTick;
        }

        tickTock();
        const interval = setInterval(tickTock, 1000);

        activeChannels.clock = {
            gain: chGain,
            interval,
            cleanup: () => { chGain.disconnect(); }
        };
    }

    // 10. 🎐 ЯПОНСКИЕ ВЕТРЯНЫЕ КОЛОКОЛЬЧИКИ ФУРИН
    function startChimesSound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(0.65, audioCtx.currentTime + 0.8);
        chGain.connect(masterGain);

        // Японская пентатоника в высоком хрустальном регистре (Хирадзёси)
        const notes = [1046.5, 1174.66, 1244.51, 1567.98, 1661.22, 2093.0, 2349.32];

        function ringNote(delay) {
            if (!activeChannels.chimes) return;
            const t = audioCtx.currentTime + delay;
            const baseFreq = notes[Math.floor(Math.random() * notes.length)];

            // Основной тон + стеклянный обертон колокольчика Фурин
            [1, 2.41].forEach((mult, idx) => {
                const osc = audioCtx.createOscillator();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(baseFreq * mult, t);

                const g = audioCtx.createGain();
                const peak = idx === 0 ? 0.16 : 0.05;
                const decay = idx === 0 ? 2.6 : 0.9;
                g.gain.setValueAtTime(0.001, t);
                g.gain.linearRampToValueAtTime(peak, t + 0.012);
                g.gain.exponentialRampToValueAtTime(0.0008, t + decay);

                osc.connect(g);
                g.connect(chGain);
                osc.start(t);
                osc.stop(t + decay + 0.05);
            });
        }

        ringNote(0.1);
        const interval = setInterval(() => {
            if (!activeChannels.chimes || Math.random() > 0.65) return;
            ringNote(0);
            if (Math.random() < 0.4) ringNote(0.25 + Math.random() * 0.35);
        }, 1800);

        activeChannels.chimes = {
            gain: chGain,
            interval,
            cleanup: () => { chGain.disconnect(); }
        };
    }

    // 11. 🏙️ НОЧНОЙ ГОРОД ЗА ОКНОМ + ГУЛ НЕОНОВОЙ ВЫВЕСКИ
    function startCitySound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(0.6, audioCtx.currentTime + 1.5);
        chGain.connect(masterGain);

        // Далёкий приглушённый гул ночных улиц
        const cityNoise = audioCtx.createBufferSource();
        cityNoise.buffer = sharedNoiseBuffer;
        cityNoise.loop = true;

        const cFilter = audioCtx.createBiquadFilter();
        cFilter.type = 'lowpass';
        cFilter.frequency.value = 210;

        cityNoise.connect(cFilter);
        cFilter.connect(chGain);
        cityNoise.start();

        // Тихое гудение неоновой вывески (120 Гц)
        const neonOsc = audioCtx.createOscillator();
        neonOsc.type = 'sawtooth';
        neonOsc.frequency.value = 120;
        const nFilter = audioCtx.createBiquadFilter();
        nFilter.type = 'bandpass';
        nFilter.frequency.value = 240;
        const nGain = audioCtx.createGain();
        nGain.gain.value = 0.022;

        neonOsc.connect(nFilter);
        nFilter.connect(nGain);
        nGain.connect(chGain);
        neonOsc.start();

        // Редкий шум проезжающей вдалеке машины по ночной дороге
        const interval = setInterval(() => {
            if (!activeChannels.city || Math.random() > 0.45) return;
            const t = audioCtx.currentTime;
            const car = audioCtx.createBufferSource();
            car.buffer = sharedNoiseBuffer;
            car.loop = true;

            const carFilter = audioCtx.createBiquadFilter();
            carFilter.type = 'bandpass';
            carFilter.frequency.setValueAtTime(250, t);
            carFilter.frequency.linearRampToValueAtTime(620, t + 2.2);
            carFilter.frequency.linearRampToValueAtTime(220, t + 4.5);

            const carGain = audioCtx.createGain();
            carGain.gain.setValueAtTime(0.001, t);
            carGain.gain.linearRampToValueAtTime(0.22, t + 2.2);
            carGain.gain.linearRampToValueAtTime(0.001, t + 4.6);

            car.connect(carFilter);
            carFilter.connect(carGain);
            carGain.connect(chGain);
            car.start(t);
            car.stop(t + 4.7);
        }, 6500);

        activeChannels.city = {
            gain: chGain,
            interval,
            cleanup: () => { cityNoise.stop(); neonOsc.stop(); chGain.disconnect(); }
        };
    }

    // 12. 💧 ПЕЩЕРА / ПОДЗЕМЕЛЬЕ С КАПАЮЩЕЙ ВОДОЙ
    function startCaveSound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(0.7, audioCtx.currentTime + 1.0);
        chGain.connect(masterGain);

        // Гулкий воздух подземелья
        const caveAir = audioCtx.createBufferSource();
        caveAir.buffer = sharedNoiseBuffer;
        caveAir.loop = true;

        const aFilter = audioCtx.createBiquadFilter();
        aFilter.type = 'bandpass';
        aFilter.frequency.value = 135;
        aFilter.Q.value = 3.0;

        const aGain = audioCtx.createGain();
        aGain.gain.value = 0.35;

        caveAir.connect(aFilter);
        aFilter.connect(aGain);
        aGain.connect(chGain);
        caveAir.start();

        // Звонкие капли воды с эффектом эха
        function dropWater(delay, vol, baseFreq) {
            if (!activeChannels.cave) return;
            const t = audioCtx.currentTime + delay;
            const osc = audioCtx.createOscillator();
            osc.type = 'sine';
            // Капля воды резко повышает тон при схлопывании пузырька ("бульк!")
            osc.frequency.setValueAtTime(baseFreq, t);
            osc.frequency.exponentialRampToValueAtTime(baseFreq * 2.3, t + 0.065);

            const g = audioCtx.createGain();
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(vol, t + 0.008);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);

            osc.connect(g);
            g.connect(chGain);
            osc.start(t);
            osc.stop(t + 0.09);
        }

        const interval = setInterval(() => {
            if (!activeChannels.cave || Math.random() > 0.65) return;
            const f = 550 + Math.random() * 550;
            // Основная капля + 2 тихих отражения эха в пещере
            dropWater(0, 0.25, f);
            dropWater(0.18, 0.08, f);
            dropWater(0.36, 0.025, f);
        }, 1400);

        activeChannels.cave = {
            gain: chGain,
            interval,
            cleanup: () => { caveAir.stop(); chGain.disconnect(); }
        };
    }

    // 13. 🐱 УЮТНОЕ МУРЛЫКАНЬЕ КОТА
    function startPurrSound() {
        initAudioEngine();
        const chGain = audioCtx.createGain();
        chGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
        chGain.gain.linearRampToValueAtTime(0.85, audioCtx.currentTime + 1.0);
        chGain.connect(masterGain);

        // Основа кошачьего мурчания — мягкая вибрация 26 Гц с дыхательным циклом (вдох-выдох)
        const purrOsc = audioCtx.createOscillator();
        purrOsc.type = 'sawtooth';
        purrOsc.frequency.value = 26.5;

        const pFilter = audioCtx.createBiquadFilter();
        pFilter.type = 'lowpass';
        pFilter.frequency.value = 145;

        const breathGain = audioCtx.createGain();
        breathGain.gain.value = 0.22;

        // Дыхательная волна котика (вдох и выдох каждые 3.5 секунды)
        const breathLfo = audioCtx.createOscillator();
        breathLfo.type = 'sine';
        breathLfo.frequency.value = 0.28;
        const breathDepth = audioCtx.createGain();
        breathDepth.gain.value = 0.14;

        breathLfo.connect(breathDepth);
        breathDepth.connect(breathGain.gain);

        purrOsc.connect(pFilter);
        pFilter.connect(breathGain);
        breathGain.connect(chGain);

        purrOsc.start();
        breathLfo.start();

        activeChannels.purr = {
            gain: chGain,
            cleanup: () => { purrOsc.stop(); breathLfo.stop(); chGain.disconnect(); }
        };
    }


const starters={rain:startRainSound,fire:startFireSound,wind:startWindSound,vinyl:startVinylSound,drone:startDroneSound,heart:startHeartSound,crickets:startCricketsSound,ocean:startOceanSound,clock:startClockSound,chimes:startChimesSound,city:startCitySound,cave:startCaveSound,purr:startPurrSound};
export async function unlockAudio(){try{if(!audioCtx)initAudioEngine();if(audioCtx.state==='suspended'||audioCtx.state==='interrupted')await audioCtx.resume();return audioCtx.state==='running'}catch{return false}}
export function audioRunning(){return audioCtx?.state==='running'}
export function activeSounds(){return Object.keys(activeChannels)}
export function mixAudio(ids,volume,immediate=false){const wanted=new Set(ids.filter(k=>Object.hasOwn(starters,k)));for(const k of activeSounds())if(!wanted.has(k))stopChannel(k,immediate);masterVolume=Math.max(0,Math.min(.65,volume))/Math.sqrt(Math.max(1,wanted.size));if(audioCtx&&masterGain)masterGain.gain.setTargetAtTime(masterVolume,audioCtx.currentTime,.06);if(!audioRunning())return;for(const k of wanted)if(!activeChannels[k])try{starters[k]()}catch{stopChannel(k,true)}}
