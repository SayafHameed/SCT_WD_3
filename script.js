  
    // ========= State =========
    const AUTH = document.getElementById('auth');
    const MENU = document.getElementById('menu');
    const QUIZ = document.getElementById('quiz');
    const RESULT = document.getElementById('result');
    const REVIEW = document.getElementById('review');

    const usernameEl = document.getElementById('username');
    const passwordEl = document.getElementById('password');
    const userDisplay = document.getElementById('userDisplay');

    const subjectEl = document.getElementById('subject');
    const qtypeEl = document.getElementById('qtype');
    const historyEl = document.getElementById('history');

    const metaEl = document.getElementById('meta');
    const qposEl = document.getElementById('qpos');
    const questionEl = document.getElementById('questionText');
    const optionsEl = document.getElementById('options');
    const textAnswerEl = document.getElementById('textAnswer');
    const controlsEl = document.getElementById('controls');
    const timeEl = document.getElementById('time');
    const progEl = document.getElementById('prog');

    const resMeta = document.getElementById('resultMeta');
    const resScore = document.getElementById('resScore');
    const resTime = document.getElementById('resTime');
    const resDate = document.getElementById('resDate');

    let currentUser = null;
    let users = JSON.parse(localStorage.getItem('users') || '{}');

    // quiz session state
    let quiz = {
      subjectId: null,
      subjectName: null,
      type: null,              // 'single' | 'boolean' | 'multiple' | 'text'
      difficulty: 'Any',
      questions: [],
      index: 0,
      answers: {},             // index -> answer (string or array for multiple)
      score: 0,
      start: 0,
      totalSeconds: 600,       // 10 minutes countdown
      timerId: null
    };

    // ========= Utilities =========
    const decode = (str) => new DOMParser().parseFromString(str, 'text/html').body.textContent || '';
    const shuffle = (arr) => [...arr].sort(()=>Math.random() - 0.5);
    const pad = n => String(n).padStart(2,'0');
    const fmtMMSS = (s) => `${pad(Math.floor(s/60))}:${pad(s%60)}`;
    const normalizeText = (s) => s.toLowerCase().replace(/[\s\W_]+/g,'').trim();

    const saveUsers = () => localStorage.setItem('users', JSON.stringify(users));
    const nowString = () => new Date().toLocaleString();

    function setView(id){
      [AUTH,MENU,QUIZ,RESULT,REVIEW].forEach(v=>v.classList.add('hidden'));
      id.classList.remove('hidden');
    }

    function renderHistory(){
      const hist = users[currentUser]?.history || [];
      if(!hist.length){ historyEl.innerHTML = '<div class="item muted">No history yet.</div>'; return; }
      historyEl.innerHTML = hist.slice().reverse().map(h => `
        <div class="item">
          <div style="display:flex; justify-content:space-between; gap:8px;">
            <strong>${h.subject}</strong><span class="pill">${h.type}</span><span class="pill">${h.difficulty||'Any'}</span>
          </div>
          <div class="muted">${h.date}</div>
          <div style="margin-top:6px;">Score: <strong>${h.score}/${h.total}</strong> — Time: <strong>${h.time}</strong></div>
        </div>
      `).join('');
    }

    // ========= Auth =========
    document.getElementById('togglePass').addEventListener('click', ()=>{
      passwordEl.type = passwordEl.type === 'password' ? 'text' : 'password';
    });

    document.getElementById('loginBtn').addEventListener('click', ()=>{
      const u = usernameEl.value.trim();
      const p = passwordEl.value.trim();
      if(!u || !p){ alert('Enter username and password'); return; }
      if(users[u] && users[u].password !== p){ alert('Wrong password'); return; }
      if(!users[u]) users[u] = { password: p, history: [] };
      saveUsers();
      currentUser = u;
      userDisplay.textContent = currentUser;
      setView(MENU);
      renderHistory();
    });

    document.getElementById('logoutBtn').addEventListener('click', ()=>{
      currentUser = null;
      setView(AUTH);
    });

    document.getElementById('clearAllBtn').addEventListener('click', ()=>{
      if(confirm('This will erase all accounts and quiz history saved in your browser. Continue?')){
        localStorage.clear();
        users = {};
        currentUser = null;
        alert('All local data cleared.');
        location.reload();
      }
    });

    // ========= Start Quiz =========
    document.getElementById('startBtn').addEventListener('click', async ()=>{
      const subjectId = subjectEl.value;
      const subjectName = subjectEl.selectedOptions[0].text;
      const selectedType = qtypeEl.value; // 'single' | 'boolean' | 'multiple' | 'text'
      const numQuestions = parseInt(document.getElementById('numQuestions').value) || 15;
      const diff = document.getElementById('difficulty').value;

      // Map to API type (OpenTDB supports 'multiple' and 'boolean')
      const apiType = selectedType === 'boolean' ? 'boolean' : 'multiple';
      let url = `https://opentdb.com/api.php?amount=${numQuestions}&category=${subjectId}&type=${apiType}`;
      if(diff) url += `&difficulty=${diff}`;

      try{
        const res = await fetch(url);
        const data = await res.json();
        if(data.response_code !== 0 || !data.results?.length){
          alert('Could not fetch questions. Try again.'); return;
        }
        quiz.subjectId = subjectId;
        quiz.subjectName = subjectName;
        quiz.type = selectedType;
        quiz.difficulty = diff || 'Any';
        quiz.questions = data.results.map(q => ({
          category: q.category,
          type: q.type, // 'multiple' | 'boolean'
          question: decode(q.question),
          correct: decode(q.correct_answer),
          incorrect: q.incorrect_answers.map(decode)
        }));
        quiz.index = 0;
        quiz.answers = {};
        quiz.score = 0;
        quiz.start = Date.now();
        startTimer();

        metaEl.textContent = `${quiz.subjectName} • ${quiz.type} • ${quiz.difficulty}`;
        setView(QUIZ);
        renderQuestion();
      }catch(e){
        alert('Network error. Please check your connection.');
      }
    });

    // ========= Timer (countdown) =========
    function startTimer(){
      clearInterval(quiz.timerId);
      let remaining = quiz.totalSeconds;
      timeEl.textContent = fmtMMSS(remaining);
      quiz.timerId = setInterval(()=>{
        remaining -= 1;
        if(remaining <= 15){ timeEl.classList.add('warn'); } else { timeEl.classList.remove('warn'); }
        timeEl.textContent = fmtMMSS(Math.max(0, remaining));
        if(remaining <= 0){
          clearInterval(quiz.timerId);
          submitQuiz(true); // auto-submit on timeout
        }
      }, 1000);
    }

    // ========= Render Question =========
    function renderQuestion(){
      const i = quiz.index;
      const q = quiz.questions[i];
      qposEl.textContent = `Q ${i+1} / ${quiz.questions.length}`;
      const pct = Math.round((i / quiz.questions.length) * 100);
      progEl.style.width = pct + '%';

      questionEl.textContent = q.question;
      optionsEl.innerHTML = '';
      textAnswerEl.classList.add('hidden');

      // Render based on chosen play type
      if(quiz.type === 'text'){
        // Fill in the blank: user types; we compare to correct answer text
        textAnswerEl.classList.remove('hidden');
        textAnswerEl.value = quiz.answers[i] || '';
      } else {
        const opts = shuffle([...q.incorrect, q.correct]);
        const prev = quiz.answers[i] || (quiz.type === 'multiple' ? [] : null);

        if(quiz.type === 'multiple'){
          // Multiple answers: display checkboxes
          opts.forEach(opt=>{
            const id = `opt-${i}-${normalizeText(opt).slice(0,10)}`;
            const checked = Array.isArray(prev) && prev.includes(opt) ? 'checked' : '';
            optionsEl.insertAdjacentHTML('beforeend', `
              <label for="${id}">
                <input id="${id}" type="checkbox" name="opt" value="${opt}" ${checked} />
                ${opt}
              </label>
            `);
          });
        } else {
          // 'single' (multiple choice) OR 'boolean'
          const isBoolean = (quiz.type === 'boolean');
          opts.forEach(opt=>{
            const id = `opt-${i}-${normalizeText(opt).slice(0,10)}`;
            const checked = prev === opt ? 'checked' : '';
            optionsEl.insertAdjacentHTML('beforeend', `
              <label for="${id}">
                <input id="${id}" type="radio" name="opt" value="${opt}" ${checked} />
                ${opt}
              </label>
            `);
          });
          // If boolean from API, ensure only True/False present (API already does)
          if(isBoolean && opts.length !== 2){
            // Fallback: restrict to True/False if something odd
          }
        }
      }

      renderControls();
    }

    // ========= Controls (Next / Submit) =========
    function renderControls(){
      const last = quiz.index === quiz.questions.length - 1;
      controlsEl.innerHTML = `
        <button class="btn-ghost" id="prevBtn" ${quiz.index===0?'disabled':''}>Previous</button>
        <button class="btn-ghost" id="skipBtn">Skip</button>
        ${last
          ? `<button class="btn" id="submitBtn">Submit Quiz</button>`
          : `<button class="btn" id="nextBtn">Next</button>`
        }
      `;

      document.getElementById('prevBtn').addEventListener('click', ()=>{
        saveAnswer(); 
        if(quiz.index > 0){ quiz.index--; renderQuestion(); }
      });
      document.getElementById('skipBtn').addEventListener('click', ()=>{
        saveAnswer(true); 
        if(quiz.index < quiz.questions.length - 1){
          quiz.index++; renderQuestion();
        } else { 
          submitQuiz(); 
        }
      });
      const nextBtn = document.getElementById('nextBtn');
      if(nextBtn) nextBtn.addEventListener('click', ()=>{
        saveAnswer(); 
        if(quiz.index < quiz.questions.length - 1){
          quiz.index++; renderQuestion();
        }
      });
      const submitBtn = document.getElementById('submitBtn');
      if(submitBtn) submitBtn.addEventListener('click', ()=> submitQuiz());
      document.getElementById('endBtn').onclick = endQuizNow;
    }

    function endQuizNow(){
      if(confirm('End the quiz now? Your current answers will be submitted.')){
        submitQuiz();
      }
    }

    // ========= Save Answers =========
    function saveAnswer(skipped=false){
      const i = quiz.index;
      if(quiz.type === 'text'){
        quiz.answers[i] = textAnswerEl.value.trim();
      } else if(quiz.type === 'multiple'){
        const checked = Array.from(optionsEl.querySelectorAll('input[name="opt"]:checked')).map(el => el.value);
        if(checked.length) {
          quiz.answers[i] = checked;
        } else {
          quiz.answers[i] = skipped ? ['__skipped__'] : (quiz.answers[i] || []);
        }
      } else {
        const sel = document.querySelector('input[name="opt"]:checked');
        quiz.answers[i] = sel ? sel.value : (skipped ? '__skipped__' : (quiz.answers[i] || null));
      }
    }

    // ========= Submit / Score =========
    function submitQuiz(auto=false){
      clearInterval(quiz.timerId);
      // Save last viewed answer (if any control triggered)
      saveAnswer();

      let score = 0;
      quiz.questions.forEach((q, idx)=>{
        const a = quiz.answers[idx];
        if(quiz.type === 'text'){
          if(a && normalizeText(a) === normalizeText(q.correct)) score++;
        } else if(quiz.type === 'multiple'){
          if(a && Array.isArray(a) && a.includes(q.correct) && a.length === 1) score++;
        } else {
          // single/boolean: compare string
          if(a && a === q.correct) score++;
        }
      });
      quiz.score = score;

      // Time taken
      const elapsedSec = Math.max(0, Math.floor((Date.now() - quiz.start)/1000));
      const elapsed = fmtMMSS(elapsedSec);

      // Persist history
      if(!users[currentUser]) users[currentUser] = { password: passwordEl.value, history: [] };
      users[currentUser].history.push({
        subject: quiz.subjectName,
        type: quiz.type,
        difficulty: quiz.difficulty,
        score: quiz.score,
        total: quiz.questions.length,
        time: elapsed,
        date: nowString()
      });
      saveUsers();

      // Show result interface
      const pct = Math.round((quiz.score/quiz.questions.length)*100);
      resMeta.textContent = `${quiz.subjectName} • ${quiz.type} • ${quiz.difficulty}`;
      resScore.textContent = `${quiz.score} / ${quiz.questions.length} (${pct}%)`;
      resTime.textContent = elapsed;
      resDate.textContent = nowString();

      setView(RESULT);
    }

    // ========= Result actions =========
    document.getElementById('newQuizBtn').addEventListener('click', ()=>{
      setView(MENU);
      renderHistory();
    });
    document.getElementById('viewHistoryBtn').addEventListener('click', ()=>{
      setView(MENU);
      renderHistory();
    });
    document.getElementById('reviewBtn').addEventListener('click', ()=>{
      reviewQuiz();
    });
    document.getElementById('closeReviewBtn').addEventListener('click', ()=>{
      setView(RESULT);
    });

    function reviewQuiz(){
      const reviewList = document.getElementById('reviewList');
      reviewList.innerHTML = '';
      quiz.questions.forEach((q, idx) => {
        const userAns = quiz.answers[idx];
        const correct = q.correct;
        let userDisplay = '';
        if(quiz.type === 'text'){
          userDisplay = userAns || '<em>No answer</em>';
        } else if(quiz.type === 'multiple'){
          userDisplay = userAns && userAns.length ? userAns.join(', ') : '<em>No answer</em>';
        } else {
          userDisplay = userAns || '<em>No answer</em>';
        }
        const correctDisplay = correct;
        const isCorrect = (Array.isArray(userAns) && userAns.includes(correct) && userAns.length === 1) || (userAns === correct);
        reviewList.insertAdjacentHTML('beforeend', `
          <div class="item">
            <div><strong>Q${idx+1}:</strong> ${q.question}</div>
            <div>Your answer: <span style="color: ${isCorrect ? 'green' : 'red'};">${userDisplay}</span></div>
            <div>Correct answer: <span style="color:green;">${correctDisplay}</span></div>
          </div>
        `);
      });
      setView(REVIEW);
    }

    // ========= Persisted session helper =========
    (function restoreIfAny(){
      const lastUser = Object.keys(users)[0];
      if(lastUser){
        // Keep app on auth by default; user logs in manually.
      }
    })();
  