(() => {
  const db = window.supabaseClient;
  if (!db) return;

  const style = document.createElement("style");
  style.textContent = `
    .study-wrap{margin:24px 0;padding:22px;background:#0b2035;border:1px solid #20d6c2;border-radius:16px;text-align:right}
    .study-wrap h3,.study-wrap h4{color:#20d6c2;margin:0 0 10px}
    .study-muted{color:#bfd0df;font-size:13px}
    .study-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
    .study-input,.study-file{width:100%;padding:12px;background:#071a2e;color:#fff;border:1px solid #456078;border-radius:9px;margin:8px 0}
    .study-btn{border:0;border-radius:9px;padding:10px 15px;background:#20d6c2;color:#071a2e;font-weight:bold;cursor:pointer}
    .study-btn:disabled{opacity:.55;cursor:wait}
    .study-btn.alt{background:#29475e;color:#fff}
    .study-card{background:#102b43;border:1px solid #31546b;border-radius:12px;padding:16px;margin-top:14px}
    .study-result{white-space:pre-wrap;line-height:1.9;color:#edf6ff}
    .study-list{display:grid;gap:10px;margin-top:12px}
    .study-item{padding:12px;background:#071a2e;border-radius:9px}
    .study-tag{font-size:12px;color:#20d6c2}
    .study-chat{display:flex;gap:8px;margin-top:12px}
    .study-chat input{flex:1;min-width:0}
    .study-error{color:#ffb4b4}.study-ok{color:#76e6c8}
    .study-table{width:100%;border-collapse:collapse;margin-top:10px}.study-table td,.study-table th{padding:9px;border-bottom:1px solid #31546b;text-align:right}
    @media(max-width:560px){.study-wrap{padding:14px}.study-chat{flex-direction:column}.study-chat button{width:100%}}
  `;
  document.head.appendChild(style);

  const dashboard = document.getElementById("studentDashboard");
  if (!dashboard) return;

  const root = document.createElement("section");
  root.className = "study-wrap";
  root.id = "myLecturesAI";
  root.innerHTML = `
    <h3>📚 محاضراتي — مساعد المذاكرة بالذكاء الاصطناعي</h3>
    <p class="study-muted">ارفع ملف PDF أو صورة واضحة للمحاضرة. هنجهز لك ملخص وشرح وأسئلة وفلاش كاردز ومصطلحات، وتقدر تسأل عن محتواها.</p>
    <label for="studyTitle">اسم المحاضرة</label>
    <input id="studyTitle" class="study-input" maxlength="100" placeholder="مثال: Upper Limb Anatomy">
    <label for="studyFile">ملف المحاضرة (PDF أو JPG أو PNG أو WEBP — حتى 8 ميجابايت)</label>
    <input id="studyFile" class="study-file" type="file" accept=".pdf,application/pdf,image/jpeg,image/png,image/webp">
    <div class="study-row">
      <button id="studyUpload" class="study-btn" type="button">رفع المحاضرة</button>
      <span id="studyUploadStatus" class="study-muted" role="status"></span>
    </div>
    <div id="studySubscriptionHint" class="study-muted" style="margin-top:10px"></div>
    <div style="height:1px;background:#31546b;margin:20px 0"></div>
    <h4>ملفاتي ومحاضراتي</h4>
    <div id="studyLectureList" class="study-list"><p class="study-muted">جاري تحميل محاضراتك...</p></div>
  `;
  dashboard.appendChild(root);

  const $ = (id) => document.getElementById(id);
  const uploadButton = $("studyUpload");
  const fileInput = $("studyFile");
  const titleInput = $("studyTitle");
  const uploadStatus = $("studyUploadStatus");
  const list = $("studyLectureList");
  const hint = $("studySubscriptionHint");
  const maxBytes = 8 * 1024 * 1024;
  const allowedTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  async function readableFunctionError(error) {
    try {
      const response = error?.context;
      if (response && typeof response.json === "function") {
        const payload = await response.json();
        if (payload?.error) return payload.error;
      }
    } catch (_) {}
    return error?.message || "حدث خطأ غير متوقع.";
  }

  function section(parent, heading, content) {
    const wrap = node("div", undefined, "study-item");
    wrap.appendChild(node("h4", heading));
    if (typeof content === "string") wrap.appendChild(node("div", content, "study-result"));
    else if (content) wrap.appendChild(content);
    parent.appendChild(wrap);
  }

  async function refreshSubscriptionHint() {
    const { data: authData } = await db.auth.getUser();
    const isOwnerTestAccount = authData?.user?.id === "7da9a327-e84b-4b7a-ab15-5d797817c07f";
    const { data, error } = await db.rpc("get_my_subscription");
    const item = Array.isArray(data) ? data[0] : data;
    const active = isOwnerTestAccount || (!error && item?.status === "active" &&
      (!item.ends_at || new Date(item.ends_at).getTime() > Date.now()));
    hint.textContent = active
      ? "حسابك مستوفي شرط الاشتراك. تشغيل الشرح والأسئلة والفلاش كاردز والشات يتطلب أيضًا توفر رصيد خدمة الذكاء الاصطناعي."
      : "رفع المحاضرات وحفظها متاحان. إنشاء الشرح والأسئلة والفلاش كاردز ومحادثة المحاضرة يتطلب اشتراكًا نشطًا وتوفر رصيد خدمة الذكاء الاصطناعي. راجع صفحة الاشتراكات.";
    hint.className = active ? "study-ok" : "study-muted";
  }

  function renderResult(card, result) {
    if (!result) return;
    section(card, "🧾 الملخص", result.summary || "لا يوجد ملخص محفوظ.");
    section(card, "🎓 الشرح المبسط", result.explanation || "لا يوجد شرح محفوظ.");

    const questions = Array.isArray(result.questions) ? result.questions : [];
    if (questions.length) {
      const box = node("div");
      questions.forEach((q, i) => {
        const item = node("details", undefined, "study-item");
        const summary = node("summary", (i + 1) + ". " + (q.question || "سؤال"));
        summary.style.cursor = "pointer";
        item.appendChild(summary);
        (q.options || []).forEach((opt, idx) => {
          const p = node("p", String.fromCharCode(65 + idx) + ") " + opt);
          p.style.margin = "6px 0";
          item.appendChild(p);
        });
        const answer = Number.isInteger(q.answer_index) ? q.options?.[q.answer_index] : "";
        item.appendChild(node("p", "الإجابة: " + (answer || "غير محددة"), "study-ok"));
        item.appendChild(node("p", q.explanation || "", "study-muted"));
        box.appendChild(item);
      });
      section(card, "📝 أسئلة الاختيار من متعدد", box);
    }

    const flashcards = Array.isArray(result.flashcards) ? result.flashcards : [];
    if (flashcards.length) {
      const box = node("div");
      flashcards.forEach((f) => {
        const item = node("details", undefined, "study-item");
        item.appendChild(node("summary", f.term || "بطاقة مراجعة"));
        item.appendChild(node("p", f.definition || "", "study-result"));
        box.appendChild(item);
      });
      section(card, "🗂️ فلاش كاردز — اضغط لإظهار الإجابة", box);
    }

    const terms = Array.isArray(result.terms) ? result.terms : [];
    if (terms.length) {
      const table = node("table", undefined, "study-table");
      const head = node("tr");
      ["English", "العربية", "المعنى"].forEach((v) => head.appendChild(node("th", v)));
      table.appendChild(head);
      terms.forEach((t) => {
        const tr = node("tr");
        [t.english, t.arabic, t.definition].forEach((v) => tr.appendChild(node("td", v || "—")));
        table.appendChild(tr);
      });
      section(card, "📖 أهم المصطلحات الطبية", table);
    }

    const chat = node("div", undefined, "study-item");
    chat.appendChild(node("h4", "💬 اسأل المحاضرة"));
    const history = Array.isArray(result.chat_history) ? result.chat_history : [];
    const transcript = node("div", undefined, "study-list");
    history.forEach((m) => {
      const msg = node("div", (m.role === "assistant" ? "المساعد: " : "أنت: ") + (m.content || ""), "study-result");
      msg.style.padding = "8px";
      msg.style.borderBottom = "1px solid #31546b";
      transcript.appendChild(msg);
    });
    chat.appendChild(transcript);
    const chatRow = node("div", undefined, "study-chat");
    const input = node("input", undefined, "study-input");
    input.placeholder = "اكتب سؤالك عن المحاضرة...";
    input.maxLength = 1500;
    input.setAttribute("aria-label", "سؤالك عن المحاضرة");
    const send = node("button", "إرسال", "study-btn");
    send.type = "button";
    send.addEventListener("click", async () => {
      const message = input.value.trim();
      if (!message) return;
      send.disabled = true;
      send.textContent = "جاري الإجابة...";
      try {
        const { data, error } = await db.functions.invoke("study-assistant", {
          body: { action: "chat", lecture_id: card.dataset.lectureId, message }
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        input.value = "";
        await loadLectures();
      } catch (e) {
        alert(await readableFunctionError(e));
      } finally {
        send.disabled = false;
        send.textContent = "إرسال";
      }
    });
    chatRow.append(input, send);
    chat.appendChild(chatRow);
    card.appendChild(chat);
  }

  async function loadLectures() {
    const { data: userData } = await db.auth.getUser();
    const user = userData?.user;
    if (!user) {
      list.replaceChildren(node("p", "سجّل الدخول لعرض محاضراتك.", "study-muted"));
      return;
    }
    await refreshSubscriptionHint();
    list.replaceChildren(node("p", "جاري تحميل محاضراتك...", "study-muted"));
    const { data: lectures, error } = await db.from("lectures")
      .select("id,title,file_name,file_path,file_type,file_size,status,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    if (error) {
      list.replaceChildren(node("p", "تعذر تحميل المحاضرات: " + error.message, "study-error"));
      return;
    }
    list.replaceChildren();
    if (!lectures?.length) {
      list.appendChild(node("p", "لسه مرفعتش محاضرات. ارفع أول محاضرة من الأعلى.", "study-muted"));
      return;
    }

    for (const lecture of lectures) {
      const card = node("article", undefined, "study-card");
      card.dataset.lectureId = lecture.id;
      const top = node("div", undefined, "study-row");
      const title = node("h4", lecture.title || lecture.file_name || "محاضرة");
      title.style.flex = "1";
      top.appendChild(title);
      top.appendChild(node("span", lecture.status === "completed" ? "تم تجهيز المحتوى" : lecture.status === "processing" ? "جاري المعالجة" : lecture.status === "failed" ? "تعذرت المعالجة" : "تم الرفع", "study-tag"));
      card.appendChild(top);
      card.appendChild(node("p", lecture.file_name + " • " + (lecture.file_type || ""), "study-muted"));

      const actions = node("div", undefined, "study-row");
      const generate = node("button", "✨ إنشاء الملخص والشرح والأسئلة", "study-btn");
      generate.type = "button";
      generate.addEventListener("click", async () => {
        generate.disabled = true;
        generate.textContent = "جاري تجهيز المحاضرة...";
        try {
          const { data, error } = await db.functions.invoke("study-assistant", {
            body: { action: "generate", lecture_id: lecture.id }
          });
          if (error) throw error;
          if (data?.error) throw new Error(data.error);
          await loadLectures();
        } catch (e) {
          alert(await readableFunctionError(e));
          generate.disabled = false;
          generate.textContent = "إعادة المحاولة";
        }
      });
      actions.appendChild(generate);

      const remove = node("button", "حذف المحاضرة", "study-btn alt");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        if (!confirm("هل تريد حذف المحاضرة وملفها؟")) return;
        remove.disabled = true;
        const { error: fileError } = await db.storage.from("lecture-files").remove([lecture.file_path]);
        if (fileError) { alert("تعذر حذف الملف: " + fileError.message); remove.disabled = false; return; }
        const { error: rowError } = await db.from("lectures").delete().eq("id", lecture.id).eq("user_id", user.id);
        if (rowError) { alert("تم حذف الملف لكن تعذر حذف سجل المحاضرة: " + rowError.message); return; }
        await loadLectures();
      });
      actions.appendChild(remove);
      card.appendChild(actions);

      const { data: result, error: resultError } = await db.from("lecture_results")
        .select("summary,explanation,questions,flashcards,terms,chat_history")
        .eq("lecture_id", lecture.id).maybeSingle();
      if (resultError) card.appendChild(node("p", "تعذر تحميل نتائج المحاضرة: " + resultError.message, "study-error"));
      else if (result) renderResult(card, result);
      list.appendChild(card);
    }
  }

  uploadButton.addEventListener("click", async () => {
    const file = fileInput.files?.[0];
    if (!file) { uploadStatus.textContent = "اختار ملف المحاضرة أولًا."; uploadStatus.className = "study-error"; return; }
    if (!allowedTypes.includes(file.type)) { uploadStatus.textContent = "الملف لازم يكون PDF أو JPG أو PNG أو WEBP."; uploadStatus.className = "study-error"; return; }
    if (file.size > maxBytes) { uploadStatus.textContent = "حجم الملف أكبر من 8 ميجابايت."; uploadStatus.className = "study-error"; return; }

    const { data: userData, error: userError } = await db.auth.getUser();
    const user = userData?.user;
    if (userError || !user) { uploadStatus.textContent = "سجّل الدخول أولًا."; uploadStatus.className = "study-error"; return; }

    uploadButton.disabled = true;
    uploadStatus.textContent = "جاري رفع المحاضرة...";
    uploadStatus.className = "study-muted";
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90) || "lecture";
    const path = user.id + "/" + crypto.randomUUID() + "-" + safeName;
    try {
      const { error: uploadError } = await db.storage.from("lecture-files").upload(path, file, {
        contentType: file.type,
        upsert: false,
      });
      if (uploadError) throw uploadError;
      const { error: insertError } = await db.from("lectures").insert({
        user_id: user.id,
        title: titleInput.value.trim() || file.name.replace(/\.[^.]+$/, ""),
        file_name: file.name,
        file_path: path,
        file_type: file.type,
        file_size: file.size,
        status: "uploaded",
      });
      if (insertError) {
        await db.storage.from("lecture-files").remove([path]);
        throw insertError;
      }
      titleInput.value = "";
      fileInput.value = "";
      uploadStatus.textContent = "تم رفع المحاضرة بنجاح.";
      uploadStatus.className = "study-ok";
      await loadLectures();
    } catch (e) {
      uploadStatus.textContent = e.message || "تعذر رفع الملف.";
      uploadStatus.className = "study-error";
    } finally {
      uploadButton.disabled = false;
    }
  });

  loadLectures();
  db.auth.onAuthStateChange(() => setTimeout(loadLectures, 0));
})();