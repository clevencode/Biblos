/**
 * Dicionário UI consumer — FR / HT (Kreyòl Ayisyen).
 */

import type { UiLocale } from "./uiLocale";

export type UiCopyKey =
| "shell.nav"
| "shell.home"
| "shell.plan"
  | "shell.bible"
  | "shell.profile"
  | "shell.admin"
  | "shell.ai"
  | "shell.cards"
  | "shell.status"
  | "cards.title"
  | "cards.create"
  | "cards.remove"
  | "cards.created"
  | "cards.removed"
  | "cards.removeConfirm"
  | "cards.summary"
  | "cards.reviewCount"
  | "cards.nothingDue"
  | "cards.empty"
  | "cards.group.due"
  | "cards.group.later"
  | "cards.status.new"
  | "cards.status.due"
  | "cards.status.in"
  | "cards.open"
  | "cards.reset"
  | "cards.delete"
  | "cards.more"
  | "cards.recite"
  | "cards.hint"
  | "cards.show"
  | "cards.textUnavailable"
  | "cards.gradeQuestion"
  | "cards.grade.again"
  | "cards.grade.hard"
  | "cards.grade.good"
  | "cards.grade.easy"
  | "cards.progress"
  | "cards.done"
  | "cards.doneSummary"
  | "cards.backToDeck"
  | "cards.endSession"
  | "cards.unit.min"
  | "cards.unit.hour"
  | "cards.unit.day"
  | "cards.unit.month"
  | "cards.unit.year"
  | "aiChat.menu"
  | "aiChat.greeting"
  | "aiChat.greetingHint"
  | "aiChat.placeholder"
  | "aiChat.openPassage"
  | "aiHistory.title"
  | "aiHistory.new"
  | "aiHistory.more"
  | "aiHistory.tab.active"
  | "aiHistory.tab.archived"
  | "aiHistory.tab.verses"
  | "aiHistory.emptyVerses"
  | "aiHistory.group.today"
  | "aiHistory.group.week"
  | "aiHistory.group.month"
  | "aiHistory.group.older"
  | "aiHistory.archive"
  | "aiHistory.unarchive"
  | "aiHistory.delete"
  | "aiHistory.deleteConfirm"
  | "aiHistory.empty"
  | "aiHistory.emptyArchived"
  | "aiHistory.data"
  | "aiHistory.dataOn"
  | "aiHistory.dataOff"
  | "aiHistory.personalize"
  | "aiHistory.personalizeHint"
  | "aiHistory.privacy"
  | "aiHistory.seen.title"
  | "aiHistory.seen.none"
  | "aiHistory.seen.readings"
  | "aiHistory.seen.opened"
  | "aiHistory.seen.highlights"
  | "aiHistory.seen.notes"
  | "aiHistory.seen.plans"
  | "aiHistory.seen.searches"
  | "aiHistory.seen.conversations"
  | "aiHistory.seen.memories"
  | "aiHistory.memory.title"
  | "aiHistory.memory.habits"
  | "aiHistory.memory.none"
  | "aiHistory.memory.forget"
  | "aiHistory.memory.forgetShort"
  | "aiHistory.memory.clear"
  | "aiHistory.memory.clearConfirm"
  | "shell.fullscreen"
  | "shell.askAi"
  | "shell.askAiDrag"
  | "shell.exitFullscreen"
  | "pull.idle"
  | "pull.release"
  | "pull.relaunching"
  | "shell.fullscreenHintTitle"
  | "shell.fullscreenHintTouch"
  | "shell.fullscreenHintKeys"
  | "common.close"
  | "common.retry"
  | "common.back"
  | "common.clear"
  | "common.confirm"
  | "common.cancel"
  | "common.reload"
  | "common.error"
  | "common.loading"
  | "common.book"
  | "common.chapters"
  | "home.greeting.morning"
  | "home.greeting.afternoon"
  | "home.greeting.evening"
  | "home.continue"
  | "home.openBible"
  | "home.dailyVerse"
  | "home.share"
  | "home.plans"
  | "home.resumePlan"
  | "home.discoverPlans"
  | "home.read"
  | "home.seeAll"
  | "home.days"
  | "home.plansEmpty"
  | "home.browsePlans"
  | "plan.title"
  | "plan.discover"
  | "plan.myPlans"
  | "plan.findPlans"
  | "plan.dayOf"
  | "plan.daysCount"
  | "plan.passageOf"
  | "plan.passagesCount"
  | "plan.passages"
  | "bible.planPassage"
  | "plan.passagesToRead"
  | "plan.nextPassage"
  | "plan.passageMarkDone"
  | "plan.passageMarked"
  | "plan.byAi"
  | "plan.delete"
  | "plan.deleteConfirm"
  | "study.ai.planCreated"
  | "study.ai.planMeta"
  | "study.ai.planStages"
  | "study.ai.planOpen"
  | "study.ai.planGone"
  | "plan.mineEmpty"
  | "plan.continue"
  | "plan.review"
  | "plan.returnToPlans"
  | "plan.stages"
  | "plan.days"
  | "plan.today"
  | "plan.nudge.behindTitle"
  | "plan.nudge.behindLead"
  | "plan.nudge.resumeTitle"
  | "plan.nudge.resumeLead"
  | "plan.nudge.resume"
  | "plan.nudge.spread"
  | "plan.nudge.dismiss"
  | "plan.catchUp.left"
  | "plan.catchUp.done"
  | "plan.dayReading"
  | "plan.dayPassage"
  | "plan.empty"
  | "plan.resume"
  | "plan.start"
  | "plan.inProgress"
  | "plan.progressLabel"
  | "plan.all"
  | "plan.emptyHint"
  | "plan.emptyPublishedHint"
  | "plan.catalogError"
  | "plan.catalogErrorHint"
  | "plan.offline"
  | "plan.offlineHint"
  | "plan.retry"
  | "plan.firebaseMissing"
  | "profile.title"
  | "profile.history"
  | "profile.clearHistory"
  | "profile.clearHistoryConfirm"
  | "profile.signIn"
  | "profile.signOut"
  | "profile.connectAccount"
  | "auth.offlineRequired"
  | "auth.loginFailed"
  | "profile.tab.account"
  | "profile.tab.prefs"
  | "profile.tab.storage"
  | "profile.tab.history"
  | "profile.tab.admin"
  | "profile.account"
  | "auth.titleUpgrade"
  | "auth.titleSoftGate"
  | "auth.leadUpgrade"
  | "auth.leadSoftGate"
  | "auth.google"
  | "auth.lastUsed"
  | "auth.continueAs"
  | "auth.otherAccount"
  | "auth.forgetAccount"
  | "auth.or"
  | "auth.email"
  | "auth.password"
  | "auth.signIn"
  | "auth.register"
  | "auth.sendLink"
  | "auth.createAccount"
  | "auth.forgotPassword"
  | "auth.backToSignIn"
  | "auth.later"
  | "auth.resetSent"
  | "auth.errorEmail"
  | "auth.errorPassword"
  | "auth.showPassword"
  | "auth.hidePassword"
  | "auth.error.generic"
  | "auth.error.invalidCredential"
  | "auth.error.wrongPassword"
  | "auth.error.userNotFound"
  | "auth.error.emailInUse"
  | "auth.error.weakPassword"
  | "auth.error.tooManyRequests"
  | "auth.error.network"
  | "auth.error.popupClosed"
  | "auth.error.missingToken"
  | "auth.error.nativeConfig"
  | "auth.signOutConfirm"
  | "auth.signOutConfirmOffline"
  | "auth.signOutConfirmAction"
  | "onboarding.welcomeTitle"
  | "onboarding.welcomeLead"
  | "onboarding.fullName"
  | "onboarding.errorName"
  | "onboarding.submit"
  | "onboarding.cancel"
  | "toast.offline"
  | "toast.markSaved"
  | "profile.theme"
  | "profile.settings"
  | "profile.language"
  | "profile.langFr"
  | "profile.langHt"
  | "profile.themeLight"
  | "profile.themeDark"
  | "profile.themeSystem"
  | "profile.storage"
  | "profile.storageCache"
  | "profile.download"
  | "profile.ready"
  | "profile.historyEmpty"
  | "profile.marks"
  | "profile.marksEmpty"
  | "profile.calculating"
  | "storage.used"
  | "storage.ofQuota"
  | "storage.offlineFiles"
  | "storage.appData"
  | "storage.offlineTitle"
  | "storage.s21Books"
  | "storage.bundled"
  | "storage.ht98Ready"
  | "storage.ht98Missing"
  | "storage.offlineHint"
  | "storage.manageTitle"
  | "storage.protected"
  | "storage.protectedHint"
  | "storage.protect"
  | "storage.unprotectedHint"
  | "storage.clearCache"
  | "storage.clearHint"
  | "storage.frees"
  | "storage.cleared"
  | "storage.clearConfirm"
  | "storage.clearAction"
  | "storage.personalSafe"
  | "profile.guestSaveTitle"
  | "profile.guestSaveLead"
  | "profile.quotaHint"
  | "profile.saveName"
  | "profile.connectedAccount"
  | "profile.group.about"
  | "profile.aboutTagline"
  | "profile.aboutAppVersion"
  | "profile.aboutTexts"
  | "profile.aboutMadeWith"
  | "sync.synced"
  | "sync.pending"
  | "sync.offline"
  | "sync.title"
  | "sync.now"
  | "sync.lastSynced"
  | "sync.never"
  | "sync.offlineDetail"
  | "sync.scope"
  | "profile.aboutUpdates"
  | "profile.aboutInstalled"
  | "profile.aboutInstallBrowserHint"
  | "profile.aboutUpToDate"
  | "profile.aboutCheckUpdate"
  | "profile.aboutChecking"
  | "profile.deleteAccount"
  | "profile.deleteAccountConfirm"
  | "profile.deleteAccountAction"
  | "profile.accountNameWithBadge"
  | "history.title"
  | "history.empty"
  | "history.recent"
  | "history.clearAll"
  | "history.clearAllConfirm"
  | "history.delete"
  | "history.close"
  | "history.count"
  | "history.countOne"
  | "bible.searchWord"
  | "bible.history"
  | "bible.prevChapter"
  | "bible.nextChapter"
  | "bible.chapters"
  | "bible.chapterN"
  | "bible.readingMinutes"
  | "bible.bookChapter"
  | "bible.nav"
  | "bible.menu"
  | "bible.menuBible"
  | "bible.version"
  | "bible.versionGroup"
  | "bible.versionUnavailable"
  | "bible.versionOffline"
  | "bible.versionBookMissing"
  | "bible.tools"
  | "bible.offlineReady"
  | "bible.offlineDownload"
  | "bible.fontSize"
  | "bible.fontSmaller"
  | "bible.fontLarger"
  | "bible.text"
  | "bible.fontChoose"
  | "bible.align"
  | "bible.alignLeft"
  | "bible.alignJustify"
  | "bible.display"
  | "bible.displayParagraphs"
  | "bible.displayVerses"
  | "bible.font.literata.label"
  | "bible.font.literata.desc"
  | "bible.font.fraunces.label"
  | "bible.font.fraunces.desc"
  | "bible.font.playfair.label"
  | "bible.font.playfair.desc"
  | "bible.font.azurio.label"
  | "bible.font.azurio.desc"
  | "bible.planProgress"
  | "bible.planPrev"
  | "bible.planNext"
  | "bible.planStage"
  | "bible.planDay"
  | "bible.audioPlayer"
  | "plan.personalNote"
  | "plan.personalNoteLead"
  | "plan.personalNoteHint"
  | "plan.personalNoteDone"
  | "plan.personalNoteSave"
  | "plan.readerNoteLead"
  | "plan.readerNoteLeadStage"
  | "plan.completeTitle"
  | "plan.completeLead"
  | "offline.title"
  | "offline.lead"
  | "offline.reconnectTitle"
  | "offline.reconnectLead"
  | "offline.downloading"
  | "offline.waiting"
  | "offline.downloadCta"
  | "swUpdate.title"
  | "swUpdate.lead"
  | "swUpdate.cta"
  | "pwaInstall.title"
  | "pwaInstall.lead"
  | "pwaInstall.apkLead"
  | "pwaInstall.iosLead"
  | "pwaInstall.cta"
  | "pwaInstall.apkCta"
  | "pwaInstall.busy"
  | "searchBooks.title"
  | "searchBooks.back"
  | "searchBooks.close"
  | "searchBooks.placeholder"
  | "searchBooks.search"
  | "searchBooks.empty"
  | "searchBooks.chapters"
  | "searchBooks.chAbbr"
  | "searchBooks.chaptersCount"
  | "study.title"
  | "study.close"
  | "study.context"
  | "study.refs"
  | "study.crossRefs"
  | "study.application"
  | "study.notes"
  | "study.tabs"
  | "study.notesLabel"
  | "study.contextEmpty"
  | "study.appEmpty"
  | "study.refsEmpty"
  | "study.notesPlaceholder"
  | "study.notesSaved"
  | "study.notesDraft"
  | "study.loadError"
  | "study.refUnavailable"
  | "study.goToPassage"
  | "study.goToChapter"
  | "study.returnToVerse"
  | "study.returnToLabel"
  | "study.returnStackDepth"
  | "study.dismissStudyJump"
  | "study.prevMark"
  | "study.nextMark"
  | "study.prevReading"
  | "study.nextReading"
  | "verse.actions"
  | "verse.passageOptions"
  | "verse.selectTitle"
  | "verse.tabVerse"
  | "verse.tabRefs"
  | "verse.tabStudy"
  | "study.ai.kicker"
  | "study.ai.demo"
  | "study.ai.empty"
  | "study.ai.stage.reading"
  | "study.ai.stage.scripture"
  | "study.ai.stage.writing"
  | "study.ai.stage.deep"
  | "study.ai.elapsed"
  | "study.ai.error"
  | "study.ai.err.unavailable"
  | "study.ai.err.busy"
  | "study.ai.err.retryIn"
  | "study.ai.waitOffline"
  | "study.ai.retryIn"
  | "study.ai.err.rateLimited"
  | "study.ai.err.invalid"
  | "study.ai.err.network"
  | "study.ai.err.forbidden"
  | "study.ai.askLabel"
  | "study.ai.askPlaceholder"
  | "study.ai.ask"
  | "study.ai.retry"
  | "study.ai.chip.explain"
  | "study.ai.chip.explainQuestion"
  | "study.ai.chip.paraphrase"
  | "study.ai.chip.paraphraseQuestion"
  | "study.ai.followUps"
  | "study.ai.continue"
  | "study.ai.continuing"
  | "study.ai.remote"
  | "study.ai.truncated"
  | "study.ai.stop"
  | "study.ai.stopped"
  | "study.ai.retrying"
  | "study.ai.meta"
  | "study.ai.quoteMore"
  | "study.ai.quoteLess"
  | "study.ai.slow"
  | "study.ai.partial"
  | "aiChat.outline"
  | "aiChat.jumpLatest"
  | "aiChat.askAbout"
  | "aiChat.askAboutPrompt"
  | "aiChat.askAboutDefault"
  | "aiChat.askAboutPlaceholder"
  | "aiChat.quoteRemove"
  | "voice.dictate"
  | "voice.listening"
  | "voice.transcribing"
  | "voice.stopDictation"
  | "voice.cancelDictation"
  | "voice.listen"
  | "voice.pause"
  | "voice.resume"
  | "voice.loading"
  | "voice.error.network"
  | "voice.error.busy"
  | "voice.error.forbidden"
  | "voice.error.empty"
  | "voice.error.denied"
  | "voice.error.unsupported"
  | "voice.error.failed"
  | "study.ai.certainty.clear"
  | "study.ai.certainty.debated"
  | "study.ai.certainty.undefined"
  | "study.ai.certainty.clearHint"
  | "study.ai.certainty.debatedHint"
  | "study.ai.certainty.undefinedHint"
  | "voice.autoSend"
  | "voice.autoSendSr"
  | "voice.discardDictated"
  | "voice.settings"
  | "voice.autoplay"
  | "voice.autoplayHint"
  | "voice.normalize"
  | "voice.normalizeHint"
  | "voice.rate"
  | "voice.rateReset"
  | "voice.mix"
  | "voice.mixHint"
  | "voice.effect"
  | "voice.effectNote"
  | "voice.effectSample"
  | "voice.effect.none"
  | "voice.effect.none.hint"
  | "voice.effect.podcast"
  | "voice.effect.podcast.hint"
  | "voice.effect.clarity"
  | "voice.effect.clarity.hint"
  | "voice.effect.sanctuary"
  | "voice.effect.sanctuary.hint"
  | "voice.choose"
  | "voice.accentNote"
  | "voice.default"
  | "voice.previewPlaying"
  | "voice.sample"
  | "voice.rowAuto"
  | "voice.rowManual"
  | "voice.prevBlock"
  | "voice.nextBlock"
  | "voice.blockHint"
  | "video.open"
  | "video.title"
  | "video.close"
  | "video.preview"
  | "video.preparing"
  | "video.retry"
  | "video.play"
  | "video.pause"
  | "video.share"
  | "video.making"
  | "video.unsupported"
  | "video.failed"
  | "video.shareFailed"
  | "video.downloaded"
  | "video.preparingParts"
  | "video.create"
  | "video.download"
  | "video.downloadedIn"
  | "video.ready"
  | "status.open"
  | "status.title"
  | "status.close"
  | "status.placeholder"
  | "status.font"
  | "status.fontTitle"
  | "status.fontGroup"
  | "status.elements"
  | "status.anchor"
  | "status.anchor.none"
  | "status.anchor.quote"
  | "status.anchor.line"
  | "status.anchor.badge"
  | "status.category"
  | "status.heading"
  | "status.markers"
  | "status.marker.none"
  | "status.marker.bullet"
  | "status.marker.dash"
  | "status.marker.check"
  | "status.marker.number"
  | "status.marker.quote"
  | "status.align.center"
  | "status.align.left"
  | "status.align.right"
  | "status.colors"
  | "status.colorOk"
  | "status.photo"
  | "status.photoFrame"
  | "status.photoChange"
  | "status.photoRemove"
  | "status.photoFailed"
  | "status.share"
  | "status.making"
  | "status.failed"
  | "status.copied"
  | "status.downloaded"
  | "status.tooLong"
  | "status.shareMany"
  | "status.makingMany"
  | "status.failedMany"
  | "status.downloadedMany"
  | "status.screens"
  | "status.screen"
  | "status.screenAdd"
  | "status.screenRemove"
  | "status.screenRemoved"
  | "status.undo"
  | "voice.stop"
  | "voice.player"
  | "voice.time"
  | "voice.download"
  | "voice.downloading"
  | "voice.downloaded"
  | "voice.downloadedIn"
  | "voice.downloadFailed"
  | "voice.share"
  | "voice.shareFailed"
  | "aiChat.nodeRenewed"
  | "aiChat.newTopic"
  | "study.ai.copy"
  | "study.ai.copied"
  | "study.ai.edit"
  | "study.ai.editing"
  | "study.ai.cancelEdit"
  | "study.ai.questionActions"
  | "verse.mark"
  | "verse.unmark"
  | "verse.markDone"
  | "verse.keepOne"
  | "verse.share"
  | "share.cardMore"
  | "share.cardMoreOne"
  | "verse.colorTitle"
  | "color.title"
  | "color.apply"
  | "passage.opening"
  | "passage.reloading"
  | "passage.preparingBooks"
  | "passage.noVerses"
  | "passage.empty"
  | "color.modify"
  | "verse.editMark"
  | "color.wheel"
  | "color.wheelValue"
  | "color.slots"
  | "color.zoom"
  | "color.zoomIn"
  | "color.zoomOut"
  | "color.slot"
  | "color.slotEmpty"
  | "color.hue.white"
  | "color.hue.lightGray"
  | "color.hue.gray"
  | "color.hue.black"
  | "color.hue.pink"
  | "color.hue.red"
  | "color.hue.orange"
  | "color.hue.yellow"
  | "color.hue.green"
  | "color.hue.cyan"
  | "color.hue.blue"
  | "color.hue.purple"
  | "word.placeholder"
  | "word.aria"
  | "word.panel"
  | "word.short"
  | "word.ot"
  | "word.nt"
  | "word.dc"
  | "word.recents"
  | "word.suggestions"
  | "word.quoteTip"
  | "word.filterBook"
  | "word.apply"
  | "word.showAll"
  | "word.partial"
  | "word.range"
  | "word.count"
  | "word.pagination"
  | "word.page"
  | "word.empty"
  | "word.emptyInBook"
  | "word.outsideBook"
  | "word.emptyBooks"
  | "word.fuzzy"
  | "word.or"
  | "word.unavailable";

type Dict = Record<UiCopyKey, string>;

const FR: Dict = {
  "shell.nav": "Navigation",
  "shell.home": "Accueil",
  "shell.plan": "Plan",
  "shell.bible": "Bible",
  "shell.profile": "Profil",
  "shell.admin": "Admin",
  "shell.ai": "IA",
  "shell.cards": "Cartes",
  "shell.status": "Texte",
  "cards.title": "Cartes",
  "cards.create": "Créer une carte",
  "cards.remove": "Retirer la carte",
  "cards.created": "Carte « {ref} » ajoutée à vos révisions.",
  "cards.removed": "Carte « {ref} » retirée.",
  "cards.removeConfirm": "Retirer la carte « {ref} » ? Sa progression de révision sera perdue.",
  "cards.summary": "{due} à revoir · {total} carte(s)",
  "cards.reviewCount": "Réviser ({count})",
  "cards.nothingDue": "Rien à revoir pour l’instant. Prochaine révision dans {when}.",
  "cards.empty": "Aucune carte. Dans la Bible, touchez un verset puis l’icône Carte pour l’apprendre par cœur.",
  "cards.group.due": "À revoir",
  "cards.group.later": "Plus tard",
  "cards.status.new": "Nouvelle",
  "cards.status.due": "À revoir",
  "cards.status.in": "Dans {when}",
  "cards.open": "Ouvrir dans la Bible",
  "cards.reset": "Recommencer",
  "cards.delete": "Retirer",
  "cards.more": "Options de la carte {ref}",
  "cards.recite": "Récitez le verset de mémoire, puis vérifiez.",
  "cards.hint": "Indice",
  "cards.show": "Afficher le verset",
  "cards.textUnavailable": "Texte indisponible pour cette version.",
  "cards.gradeQuestion": "Comment l’avez-vous retenu ?",
  "cards.grade.again": "À revoir",
  "cards.grade.hard": "Difficile",
  "cards.grade.good": "Correct",
  "cards.grade.easy": "Facile",
  "cards.progress": "Carte {n} sur {total}",
  "cards.done": "Session terminée",
  "cards.doneSummary": "{count} révision(s) faite(s). Les cartes reviendront au bon moment pour être retenues durablement.",
  "cards.backToDeck": "Retour aux cartes",
  "cards.endSession": "Arrêter la révision",
  "cards.unit.min": "min",
  "cards.unit.hour": "h",
  "cards.unit.day": "j",
  "cards.unit.month": "mois",
  "cards.unit.year": "an",
  "aiChat.menu": "Conversations",
  "aiChat.greeting": "Une question sur la Bible ?",
  "aiChat.greetingHint": "Demandez ce que vous voulez : l’IA répond en s’appuyant sur l’Écriture.",
  "aiChat.placeholder": "Écrire à Biblos IA…",
  "aiChat.openPassage": "Ouvrir {ref} dans la Bible",
  "aiHistory.title": "Biblos IA",
  "aiHistory.new": "Nouvelle conversation",
  "aiHistory.more": "Options pour {ref}",
  "aiHistory.tab.active": "Conversations",
  "aiHistory.tab.archived": "Archivées",
  "aiHistory.tab.verses": "Études de versets",
  "aiHistory.emptyVerses":
    "Aucune étude de verset. Touchez un verset dans la Bible, puis « Étude », pour interroger l’IA.",
  "aiHistory.group.today": "Aujourd’hui",
  "aiHistory.group.week": "7 derniers jours",
  "aiHistory.group.month": "30 derniers jours",
  "aiHistory.group.older": "Plus ancien",
  "aiHistory.archive": "Archiver",
  "aiHistory.unarchive": "Désarchiver",
  "aiHistory.delete": "Supprimer",
  "aiHistory.deleteConfirm": "Supprimer la conversation « {ref} » ? Cette action est définitive.",
  "aiHistory.empty": "Aucune conversation pour l’instant.",
  "aiHistory.emptyArchived": "Aucune conversation archivée.",
  "aiHistory.data": "Données et mémoire",
  "aiHistory.dataOn": "Personnalisation activée",
  "aiHistory.dataOff": "Personnalisation désactivée",
  "aiHistory.personalize": "Personnaliser avec mon activité",
  "aiHistory.personalizeHint": "Toute votre activité (habitudes de lecture, surlignages, notes, plans, recherches, conversations passées) et la mémoire de l’IA accompagnent vos questions ; l’IA n’en reçoit que ce qui sert à chaque question, et ne vous le rappelle pas à chaque réponse.",
  "aiHistory.seen.title": "Ce que l’IA voit",
  "aiHistory.seen.none": "Aucune activité pour l’instant : lisez, surlignez ou prenez des notes, l’IA en tiendra compte.",
  "aiHistory.seen.readings": "Chapitres lus",
  "aiHistory.seen.opened": "Chapitres ouverts (lecture non vérifiée)",
  "aiHistory.seen.highlights": "Versets surlignés",
  "aiHistory.seen.notes": "Notes",
  "aiHistory.seen.plans": "Plans de lecture",
  "aiHistory.seen.searches": "Recherches",
  "aiHistory.seen.conversations": "Conversations IA",
  "aiHistory.seen.memories": "Souvenirs de l’IA",
  "aiHistory.memory.title": "Mémoire de l’IA",
  "aiHistory.memory.habits": "Vos habitudes de lecture — jours de lecture : {days} · série actuelle : {streak} · Bible parcourue : {percent} %",
  "aiHistory.memory.none": "L’IA retiendra ici ce qu’elle apprend de vous au fil des conversations (objectifs, façon d’étudier…). Vous pouvez tout effacer.",
  "aiHistory.memory.forget": "Oublier : {text}",
  "aiHistory.memory.forgetShort": "Oublier",
  "aiHistory.memory.clear": "Tout oublier",
  "aiHistory.memory.clearConfirm": "Effacer la mémoire de l’IA (habitudes de lecture et souvenirs) sur tous vos appareils ? Vos lectures, notes et conversations restent.",
  "aiHistory.privacy": "L’historique est enregistré sur cet appareil et synchronisé avec votre compte Biblos. Vos questions, le chapitre ouvert dans la Bible, et le résumé de votre activité si la personnalisation est activée, sont envoyés à l’IA (xAI) uniquement pour obtenir une réponse.",
  "shell.fullscreen": "Plein écran",
  "shell.askAi": "Demander à l’IA",
  "shell.askAiDrag": "Demander à l’IA · glisser (ou flèches) pour déplacer",
  "shell.exitFullscreen": "Quitter le plein écran",
  "pull.idle": "Tirer pour relancer",
  "pull.release": "Relâcher pour relancer",
  "pull.relaunching": "Relancement…",
  "shell.fullscreenHintTitle": "Plein écran",
  "shell.fullscreenHintTouch": "Touchez {icon} pour quitter",
  "shell.fullscreenHintKeys": "Échap ou {icon} pour quitter",
  "common.close": "Fermer",
  "common.retry": "Réessayer",
  "common.back": "Retour",
  "common.clear": "Effacer",
  "common.confirm": "Confirmer ?",
  "common.cancel": "Annuler",
  "common.reload": "Recharger",
  "common.error": "Une erreur est survenue",
  "common.loading": "Chargement…",
  "common.book": "Livre",
  "common.chapters": "Chapitres",
  "home.greeting.morning": "Bonjour",
  "home.greeting.afternoon": "Bon après-midi",
  "home.greeting.evening": "Bonsoir",
  "home.continue": "Continuer la lecture",
  "home.openBible": "Ouvrir la Bible",
  "home.dailyVerse": "Verset du jour",
  "home.share": "Partager",
  "home.plans": "Plans de lecture",
  "home.resumePlan": "Reprendre",
  "home.discoverPlans": "Découvrir les plans",
  "home.read": "Lire",
  "home.seeAll": "Voir tout",
  "home.days": "{done}/{total} jours",
  "home.plansEmpty": "Choisissez un parcours guidé dans l’onglet Plan.",
  "home.browsePlans": "Parcourir les plans",
  "plan.title": "Plans",
  "plan.discover": "Découvrir",
  "plan.myPlans": "Mes plans",
  "plan.findPlans": "Découvrir",
  "plan.dayOf": "Jour {done} sur {total}",
  "plan.daysCount": "{total} jours",
  "plan.passageOf": "Passage {done} sur {total}",
  "plan.passagesCount": "{total} passages",
  "plan.passages": "Passages",
  "bible.planPassage": "Passage {n}",
  "plan.passagesToRead": "Passage à lire",
  "plan.nextPassage": "Passage suivant",
  "plan.passageMarkDone": "Marquer le passage comme lu",
  "plan.passageMarked": "Passage marqué comme lu",
  "plan.byAi": "Créé avec l’IA",
  "plan.delete": "Supprimer ce plan",
  "plan.deleteConfirm": "Supprimer « {title} » et sa progression ?",
  "study.ai.planCreated": "Plan créé",
  "study.ai.planMeta": "{count} passages",
  "study.ai.planStages": "{stages} étapes",
  "study.ai.planOpen": "Ouvrir le plan",
  "study.ai.planGone": "Ce plan a été supprimé.",
  "plan.mineEmpty": "Vous n’avez pas encore de plan en cours.",
  "plan.continue": "Continuer",
  "plan.review": "Revoir",
  "plan.returnToPlans": "Plan",
  "plan.stages": "Étapes",
  "plan.days": "Jours",
  "plan.today": "Aujourd’hui",
  "plan.nudge.behindTitle": "{n} jours à rattraper",
  "plan.nudge.behindLead": "Rien de ce que vous avez lu n’est perdu. « Reprendre ici » repart du jour {jour} aujourd’hui ; « Répartir » ajoute une lecture par jour jusqu’à rattraper.",
  "plan.nudge.resumeTitle": "Reprendre ce plan ?",
  "plan.nudge.resumeLead": "Dernière lecture il y a {n} jours. « Reprendre ici » repart du jour {jour} aujourd’hui, sans rien perdre.",
  "plan.nudge.resume": "Reprendre ici",
  "plan.nudge.spread": "Répartir",
  "plan.nudge.dismiss": "Plus tard",
  "plan.catchUp.left": "Rattrapage : encore {n} lecture(s) aujourd’hui",
  "plan.catchUp.done": "Rattrapage : objectif du jour atteint",
  "plan.dayReading": "Lecture du jour",
  "plan.dayPassage": "Passage du jour",
  "plan.empty": "Aucun plan disponible",
  "plan.resume": "Reprendre",
  "plan.start": "Commencer",
  "plan.inProgress": "En cours",
  "plan.progressLabel": "Progression du plan",
  "plan.all": "Tous les plans",
  "plan.emptyHint":
    "Les parcours guidés apparaîtront ici dès qu’ils seront publiés.",
  "plan.emptyPublishedHint":
    "Aucun parcours publié pour le moment. Vérifiez la connexion ou réessayez.",
  "plan.catalogError": "Catalogue indisponible",
  "plan.catalogErrorHint": "Impossible de charger les plans pour le moment.",
  "plan.offline": "Plans hors ligne",
  "plan.offlineHint":
    "Le catalogue n’est pas configuré sur cet appareil. Vous pouvez toujours ouvrir la Bible.",
  "plan.retry": "Réessayer",
  "plan.firebaseMissing":
    "Firebase n’est pas inclus dans cette build. Recompilez l’APK avec VITE_FIREBASE_* dans .env.",
  "profile.title": "Profil",
  "profile.history": "Historique",
  "profile.clearHistory": "Effacer",
  "profile.clearHistoryConfirm": "Confirmer ?",
  "profile.signIn": "Se connecter",
  "profile.signOut": "Se déconnecter",
  "profile.connectAccount": "Connecter un compte",
  "auth.offlineRequired":
    "Connexion Internet requise pour te connecter. Vérifie ton réseau puis réessaie.",
  "auth.loginFailed": "La connexion a échoué.",
  "profile.tab.account": "Compte",
  "profile.tab.prefs": "Préfs",
  "profile.tab.storage": "Stockage",
  "profile.tab.history": "Historique",
  "profile.tab.admin": "Admin",
  "profile.account": "Compte",
  "auth.titleUpgrade": "Sauvegarder mes études",
  "auth.titleSoftGate": "Garde tes surlignages",
  "auth.leadUpgrade":
    "Connecte-toi avec Google pour synchroniser marques, notes et plans entre tes appareils.",
  "auth.leadSoftGate":
    "En mode invité, tu peux marquer jusqu’à 10 versets sur cet appareil. Connecte Google pour continuer et retrouver tes surlignages partout.",
  "auth.google": "Continuer avec Google",
  "auth.lastUsed": "Dernière connexion",
  "auth.continueAs": "Continuer en tant que {name}",
  "auth.otherAccount": "Utiliser un autre compte",
  "auth.forgetAccount": "Oublier ce compte sur cet appareil",
  "auth.or": "ou",
  "auth.email": "E-mail",
  "auth.password": "Mot de passe",
  "auth.signIn": "Se connecter",
  "auth.register": "Créer un compte",
  "auth.sendLink": "Envoyer le lien",
  "auth.createAccount": "Créer un compte",
  "auth.forgotPassword": "Mot de passe oublié ?",
  "auth.backToSignIn": "Retour à la connexion",
  "auth.later": "Plus tard",
  "auth.resetSent":
    "E-mail de réinitialisation envoyé. Vérifie ta boîte de réception.",
  "auth.errorEmail": "Indique ton e-mail.",
  "auth.errorPassword": "Mot de passe : au moins 6 caractères.",
  "auth.showPassword": "Afficher le mot de passe",
  "auth.hidePassword": "Masquer le mot de passe",
  "auth.error.generic": "Connexion impossible. Réessaie dans un instant.",
  "auth.error.invalidCredential":
    "E-mail ou mot de passe incorrect.",
  "auth.error.wrongPassword": "Mot de passe incorrect.",
  "auth.error.userNotFound": "Aucun compte trouvé pour cet e-mail.",
  "auth.error.emailInUse": "Cet e-mail est déjà associé à un compte.",
  "auth.error.weakPassword":
    "Mot de passe trop faible (au moins 6 caractères).",
  "auth.error.tooManyRequests":
    "Trop de tentatives. Réessaie plus tard.",
  "auth.error.network": "Réseau indisponible. Vérifie ta connexion.",
  "auth.error.popupClosed": "Connexion annulée.",
  "auth.error.missingToken":
    "Connexion Google incomplète (jeton manquant). Vérifie google-services.json sur l’APK.",
  "auth.error.nativeConfig":
    "Google Sign-In mal configuré (SHA-1/256 ou google-services.json). Vérifie Firebase Console.",
  "auth.signOutConfirm":
    "Tes données synchronisées restent en sécurité dans le cloud et reviendront à la prochaine connexion. Elles seront retirées de cet appareil.",
  "auth.signOutConfirmOffline":
    "Tu es hors ligne : les modifications pas encore envoyées peuvent être perdues.",
  "auth.signOutConfirmAction": "Se déconnecter de cet appareil",
  "onboarding.welcomeTitle": "Bienvenue",
  "onboarding.welcomeLead":
    "Confirme ou ajuste ton nom. Ton compte synchronise tes données entre appareils.",
  "onboarding.fullName": "Nom complet",
  "onboarding.errorName": "Indique ton nom complet pour continuer.",
  "onboarding.submit": "Continuer",
  "onboarding.cancel": "Annuler",
  "toast.offline": "Hors ligne — tout reste enregistré sur cet appareil.",
  "toast.markSaved": "Surlignage enregistré",
  "profile.theme": "Thème",
  "profile.settings": "Préférences",
  "profile.language": "Langue",
  "profile.langFr": "Français",
  "profile.langHt": "Kreyòl",
  "profile.themeLight": "Clair",
  "profile.themeDark": "Sombre",
  "profile.themeSystem": "Système",
  "profile.storage": "Stockage",
  "profile.storageCache": "Cache",
  "profile.download": "Télécharger",
  "profile.ready": "Prêt",
  "profile.historyEmpty": "Aucune lecture enregistrée pour le moment.",
  "profile.marks": "Surlignages",
  "profile.marksEmpty": "Aucun verset surligné pour le moment.",
  "profile.calculating": "Calcul…",
  "storage.used": "{used} utilisés",
  "storage.ofQuota": "sur {quota} disponibles sur cet appareil",
  "storage.offlineFiles": "Fichiers hors ligne (app et Bibles)",
  "storage.appData": "Index de recherche et données de l’app",
  "storage.offlineTitle": "Bibles hors ligne",
  "storage.s21Books": "{n}/{total} livres disponibles hors ligne",
  "storage.bundled": "Incluse dans l’app",
  "storage.ht98Ready": "Disponible hors ligne",
  "storage.ht98Missing": "Pas encore enregistrée",
  "storage.offlineHint": "Avec une connexion, les Bibles sont gardées automatiquement sur l’appareil (sauf en mode économie de données) ; les livres lus le sont toujours.",
  "storage.manageTitle": "Gérer",
  "storage.protected": "Stockage protégé",
  "storage.protectedHint": "Le navigateur ne l’effacera pas automatiquement",
  "storage.protect": "Protéger le stockage",
  "storage.unprotectedHint": "Sans protection, le navigateur peut effacer les Bibles hors ligne s’il manque d’espace",
  "storage.clearCache": "Vider le cache",
  "storage.clearHint": "Bibles hors ligne et références croisées",
  "storage.frees": "Libère {size}",
  "storage.cleared": "Cache vidé",
  "storage.clearConfirm": "Les Bibles hors ligne seront de nouveau enregistrées à la prochaine lecture (connexion nécessaire).",
  "storage.clearAction": "Vider",
  "storage.personalSafe": "Tes surlignages, notes, plans et historique ne sont jamais effacés par cette action.",
  "profile.guestSaveTitle": "Sauvegarder mes études",
  "profile.guestSaveLead":
    "Connecte Google pour synchroniser tes marques, notes et plans.",
  "profile.quotaHint":
    "{used}/{total} surlignages — relie un compte pour continuer sereinement",
  "profile.saveName": "Enregistrer",
  "profile.connectedAccount": "Compte connecté",
  "profile.group.about": "À propos",
  "profile.aboutTagline":
    "Lire, étudier et méditer la Bible — même hors ligne.",
  "profile.aboutAppVersion": "Version de l’app",
  "profile.aboutTexts": "Textes bibliques",
  "profile.aboutMadeWith": "Fait avec soin pour la lecture quotidienne.",
  "sync.synced": "Activités sauvegardées",
  "sync.pending": "Enregistrement…",
  "sync.offline": "Hors ligne · gardé sur l’appareil",
  "sync.title": "Synchronisation",
  "sync.now": "Synchroniser maintenant",
  "sync.lastSynced": "Dernière synchronisation : {when}",
  "sync.never": "Pas encore synchronisé",
  "sync.offlineDetail": "Hors ligne · tes activités seront envoyées au retour du réseau",
  "sync.scope": "Surlignages, notes, progression des plans et historique sont synchronisés entre tes appareils.",
  "profile.aboutUpdates": "Installation et mises à jour",
  "profile.aboutInstalled": "App installée",
  "profile.aboutInstallBrowserHint": "Ouvrez le menu du navigateur puis « Installer l’app ».",
  "profile.aboutUpToDate": "Vous avez la dernière version",
  "profile.aboutCheckUpdate": "Rechercher une mise à jour",
  "profile.aboutChecking": "Vérification…",
  "profile.deleteAccount": "Supprimer mon compte",
  "profile.deleteAccountConfirm":
    "Les bibles S21/HT98 resteront sur l’appareil. Tes données cloud et locales personnelles seront effacées.",
  "profile.deleteAccountAction": "Confirmer la suppression",
  "profile.accountNameWithBadge": "{name} (Assinante)",
  "history.title": "Historique",
  "history.empty": "Aucune lecture enregistrée pour l’instant.",
  "history.recent": "Chapitres ouverts récemment",
  "history.clearAll": "Effacer tout",
  "history.clearAllConfirm": "Effacer tout l’historique de lecture ?",
  "history.delete": "Supprimer",
  "history.close": "Fermer l’historique",
  "history.count": "{n} lectures",
  "history.countOne": "{n} lecture",
  "bible.searchWord": "Rechercher un mot dans la Bible",
  "bible.history": "Historique",
  "bible.prevChapter": "Chapitre précédent",
  "bible.nextChapter": "Chapitre suivant",
  "bible.chapters": "Chapitres",
  "bible.chapterN": "Chapitre {n}",
  "bible.readingMinutes": "{n} min de lecture",
  "bible.bookChapter": "Livre et chapitre",
  "bible.nav": "Navigation biblique",
  "bible.menu": "Menu",
  "bible.menuBible": "Menu Bible",
  "bible.version": "Version",
  "bible.versionGroup": "Version de la Bible",
  "bible.versionUnavailable": "{version} est indisponible pour le moment. Réessayez.",
  "bible.versionOffline": "Hors ligne : {version} n’est pas encore enregistrée sur cet appareil. Connectez-vous une fois pour l’enregistrer.",
  "bible.versionBookMissing": "{book} n'existe pas dans {version} — reprise à {place}.",
  "bible.tools": "Outils",
  "bible.offlineReady": "Bible hors ligne",
  "bible.offlineDownload": "Télécharger hors ligne",
  "bible.fontSize": "Taille du texte",
  "bible.fontSmaller": "Réduire la taille du texte",
  "bible.fontLarger": "Augmenter la taille du texte",
  "bible.text": "Texte",
  "bible.fontChoose": "Police",
  "bible.align": "Alignement",
  "bible.alignLeft": "À gauche",
  "bible.alignJustify": "Justifié",
  "bible.display": "Affichage",
  "bible.displayParagraphs": "Paragraphes",
  "bible.displayVerses": "Versets",
  "bible.font.literata.label": "Literata",
  "bible.font.literata.desc": "Lecture numérique",
  "bible.font.fraunces.label": "Fraunces",
  "bible.font.fraunces.desc": "Accueillante",
  "bible.font.playfair.label": "Playfair",
  "bible.font.playfair.desc": "Éditoriale",
  "bible.font.azurio.label": "Azurio",
  "bible.font.azurio.desc": "Contemporaine",
  "bible.planProgress": "Progression du plan",
  "bible.planPrev": "Passage précédent du plan",
  "bible.planNext": "Passage suivant du plan",
  "bible.planStage": "Étape {n}",
  "bible.planDay": "Jour {n}",
  "bible.audioPlayer": "Lecteur audio",
  "plan.personalNote": "Note personnelle",
  "plan.personalNoteLead":
    "Note personnelle — ajoute une réflexion (optionnel).",
  "plan.personalNoteHint": "Optionnelle · hors du parcours de lecture",
  "plan.personalNoteDone": "Écrite",
  "plan.personalNoteSave": "Enregistrer",
  "plan.readerNoteLead":
    "Jour terminé — ajoute une réflexion (optionnel).",
  "plan.readerNoteLeadStage":
    "Étape terminée — ajoute une note personnelle (optionnel).",
  "plan.completeTitle": "Plan terminé",
  "plan.completeLead":
    "Tu as parcouru tout le parcours. Tu peux le relire quand tu veux.",
  "offline.title": "Chapitre hors ligne indisponible",
  "offline.lead":
    "Ce chapitre doit être téléchargé pour une lecture sans connexion. Vos marques et l’avancement restent enregistrés sur l’appareil.",
  "offline.reconnectTitle": "Connexion requise pour télécharger",
  "offline.reconnectLead":
    "Cette version n’est pas encore disponible hors ligne. Reconnectez-vous pour la télécharger ; ensuite la lecture et la recherche fonctionneront sans réseau.",
  "offline.downloading": "Téléchargement…",
  "offline.waiting": "En attente de connexion",
  "offline.downloadCta": "Télécharger la Bible hors ligne",
  "swUpdate.title": "Nouvelle version",
  "swUpdate.lead": "Une mise à jour est prête à installer.",
  "swUpdate.cta": "Mettre à jour",
  "pwaInstall.title": "Installer l’app Biblos",
  "pwaInstall.lead":
    "Ajoute Biblos à l’écran d’accueil pour l’ouvrir comme une application.",
  "pwaInstall.apkLead":
    "Télécharge l’APK Android pour installer Biblos hors du navigateur.",
  "pwaInstall.iosLead":
    "Touche Partager, puis « Sur l’écran d’accueil ».",
  "pwaInstall.cta": "Installer l’app",
  "pwaInstall.apkCta": "Télécharger l’app (APK)",
  "pwaInstall.busy": "Installation…",
  "searchBooks.title": "Livres",
  "searchBooks.back": "Retour aux livres",
  "searchBooks.close": "Fermer",
  "searchBooks.placeholder": "Genèse, Psaumes, Jean…",
  "searchBooks.search": "Rechercher un livre",
  "searchBooks.empty": "Aucun livre",
  "searchBooks.chapters": "Chapitres",
  "searchBooks.chAbbr": "{n} ch.",
  "searchBooks.chaptersCount": "{n} chapitre(s)",
  "study.title": "Étude",
  "study.close": "Fermer l’étude",
  "study.context": "Contexte",
  "study.refs": "Références",
  "study.crossRefs": "Référence croisée",
  "study.application": "Application",
  "study.notes": "Notes",
  "study.tabs": "Sections d’étude",
  "study.notesLabel": "Mes notes",
  "study.contextEmpty": "Contexte historique non disponible pour ce verset.",
  "study.appEmpty": "Application pratique à venir pour ce passage.",
  "study.refsEmpty": "Aucune référence croisée pour ce verset.",
  "study.notesPlaceholder": "Écrire une note personnelle…",
  "study.notesSaved": "Enregistré · sync si connecté",
  "study.notesDraft": "Brouillon local",
  "study.loadError": "Erreur de chargement",
  "study.refUnavailable": "Texte de ce passage indisponible pour cette version.",
  "study.goToPassage": "Aller au verset",
  "study.goToChapter": "Aller au chapitre",
  "study.returnToVerse": "Retourner aux références",
  "study.returnToLabel": "Retourner à {label}",
  "study.returnStackDepth": "{n} niveaux dans la chaîne d’étude",
  "study.dismissStudyJump": "Quitter la chaîne d’étude",
  "study.prevMark": "Surlignage précédent",
  "study.nextMark": "Surlignage suivant",
  "study.prevReading": "Lecture précédente",
  "study.nextReading": "Lecture suivante",
  "verse.actions": "Actions du verset",
  "verse.passageOptions": "Options",
  "verse.selectTitle": "Versets",
  "verse.tabVerse": "Verset",
  "verse.tabRefs": "Référence",
  "verse.tabStudy": "Étude",
  "study.ai.kicker": "Étude avec l’IA",
  "study.ai.demo": "Démonstration : contenu d’exemple, l’IA n’est pas encore connectée.",
  "study.ai.empty": "Posez votre question sur ce passage : l’IA répond en s’appuyant sur la Bible.",
  "study.ai.stage.reading": "Lecture de votre question…",
  "study.ai.stage.scripture": "Recherche des références bibliques…",
  "study.ai.stage.writing": "Rédaction de la réponse…",
  "study.ai.stage.deep": "Réflexion approfondie — une question riche demande un peu plus de temps…",
  "study.ai.elapsed": "{seconds} s",
  "study.ai.error": "La réponse n’a pas pu être obtenue. Reposez la question.",
  "study.ai.err.unavailable": "L’étude par IA n’est pas encore disponible.",
  "study.ai.err.busy": "Le service est très sollicité : réessayez dans un instant.",
  "study.ai.err.retryIn": "Trop de demandes : réessayez dans {time}.",
  "study.ai.waitOffline": "Hors ligne — la question partira dès le retour du réseau.",
  "study.ai.retryIn": "Nouvelle tentative dans {seconds} s…",
  "study.ai.err.rateLimited": "Trop de demandes : réessayez dans quelques minutes.",
  "study.ai.err.invalid": "Passage trop long ou invalide : sélectionnez moins de versets.",
  "study.ai.err.network": "Pas de connexion : vérifiez le réseau et réessayez.",
  "study.ai.err.forbidden": "Accès réservé à l’administrateur : reconnectez-vous.",
  "study.ai.askLabel": "Poser une question sur ce passage",
  "study.ai.askPlaceholder": "Ex. : pourquoi ce mot plutôt qu’un autre ?",
  "study.ai.ask": "Demander",
  "study.ai.retry": "Réessayer",
  "study.ai.chip.explain": "Expliquer",
  "study.ai.chip.explainQuestion": "Expliquer {ref}",
  "study.ai.chip.paraphrase": "Paraphraser",
  "study.ai.chip.paraphraseQuestion": "Paraphraser {ref}",
  "study.ai.followUps": "Suggestions",
  "study.ai.continue": "Continuer",
  "study.ai.continuing": "Suite de la réponse…",
  "study.ai.remote": "Réponse en cours sur un autre appareil…",
  "study.ai.truncated": "Réponse longue, coupée ici.",
  "study.ai.stop": "Arrêter la réponse",
  "study.ai.stopped": "Réponse interrompue.",
  "study.ai.retrying": "Nouvelle tentative…",
  "study.ai.meta": "{version} · Réponse générée par IA, à vérifier dans la Bible",
  "study.ai.quoteMore": "Voir le passage complet",
  "study.ai.quoteLess": "Réduire",
  "study.ai.slow": "Cela prend plus de temps que d’habitude… la réponse continue.",
  "study.ai.partial": "Réponse incomplète. {reason}",
  "aiChat.outline": "Sommaire",
  "aiChat.jumpLatest": "Nouvelle réponse",
  "aiChat.askAbout": "Demander à propos",
  "aiChat.askAboutPrompt": "À propos de « {quote} » : {question}",
  "aiChat.askAboutDefault": "explique-moi ce passage.",
  "aiChat.askAboutPlaceholder": "Votre question sur cet extrait…",
  "aiChat.quoteRemove": "Retirer l’extrait",
  "voice.dictate": "Dicter",
  "voice.listening": "Je vous écoute…",
  "voice.transcribing": "Transcription…",
  "voice.stopDictation": "Terminer la dictée",
  "voice.cancelDictation": "Annuler la dictée",
  "voice.listen": "Écouter",
  "voice.pause": "Pause",
  "voice.resume": "Reprendre",
  "voice.loading": "Préparation…",
  "voice.error.network": "Hors ligne : dictée et écoute indisponibles.",
  "voice.error.busy": "Service vocal occupé : réessayez.",
  "voice.error.forbidden": "Voix réservée aux comptes autorisés.",
  "voice.error.empty": "Je n’ai rien entendu : réessayez.",
  "voice.error.denied": "Micro refusé : autorisez-le dans les réglages.",
  "voice.error.unsupported": "Dictée indisponible sur cet appareil.",
  "voice.error.failed": "Voix indisponible pour le moment.",
  "study.ai.certainty.clear": "Clair dans le texte",
  "study.ai.certainty.debated": "Débattu",
  "study.ai.certainty.undefined": "Non défini par le texte",
  "study.ai.certainty.clearHint": "Le texte le dit clairement",
  "study.ai.certainty.debatedHint": "Des chrétiens sérieux lisent ce texte autrement",
  "study.ai.certainty.undefinedHint": "Le texte ne tranche pas cette question",
  "voice.autoSend": "Envoi automatique dans {s} s",
  "voice.autoSendSr": "Texte dicté : envoi automatique dans 10 secondes sans modification.",
  "voice.discardDictated": "Annuler le texte dicté",
  "voice.settings": "Voix",
  "voice.autoplay": "Lecture automatique",
  "voice.autoplayHint": "Lit chaque nouvelle réponse dès qu’elle est écrite.",
  "voice.normalize": "Normaliser la voix",
  "voice.normalizeHint": "Volume régulier d’une phrase à l’autre, sans pics, aussi dans l’audio téléchargé.",
  "voice.rate": "Vitesse de lecture",
  "voice.rateReset": "Revenir à la vitesse normale",
  "voice.mix": "Jouer avec les autres sons",
  "voice.mixHint": "La voix passe par-dessus la musique ou une autre app au lieu de la mettre en pause.",
  "voice.effect": "Effet de voix",
  "voice.effectNote": "Touchez un effet pour l’écouter. Pour l’écoute dans l’app ; l’audio téléchargé reste sans effet.",
  "voice.effectSample": "Car Dieu a tant aimé le monde qu’il a donné son Fils unique.",
  "voice.effect.none": "Aucun",
  "voice.effect.none.hint": "La voix telle quelle",
  "voice.effect.podcast": "Podcast",
  "voice.effect.podcast.hint": "Chaleureuse et proche, comme à la radio",
  "voice.effect.clarity": "Clarté",
  "voice.effect.clarity.hint": "Plus nette sur un petit haut-parleur ou dans le bruit",
  "voice.effect.sanctuary": "Sanctuaire",
  "voice.effect.sanctuary.hint": "Légère résonance d’église",
  "voice.choose": "Choisir une voix",
  "voice.accentNote": "Touchez une voix pour la choisir et l’écouter. Conçues d’abord pour l’anglais : l’accent en français varie.",
  "voice.default": "Par défaut",
  "voice.previewPlaying": "Extrait en cours · touchez pour arrêter",
  "voice.sample": "Bonjour, je suis {name}. Que la paix du Seigneur soit avec vous.",
  "voice.rowAuto": "Lecture automatique · {name}",
  "voice.rowManual": "Voix : {name}",
  "voice.prevBlock": "Paragraphe précédent",
  "voice.nextBlock": "Paragraphe suivant",
  "voice.blockHint": "Écouter à partir d’ici",
  "video.open": "Vidéo",
  "video.title": "Vidéo à partager",
  "video.close": "Fermer",
  "video.preview": "Aperçu de la vidéo",
  "video.preparing": "Préparation de la voix…",
  "video.retry": "Réessayer",
  "video.play": "Lire l’aperçu",
  "video.pause": "Pause",
  "video.share": "Partager la vidéo",
  "video.making": "Création de la vidéo… {percent} %",
  "video.unsupported": "Cet appareil ne permet pas de créer la vidéo.",
  "video.failed": "La vidéo n’a pas pu être créée.",
  "video.shareFailed": "Le partage n’a pas abouti.",
  "video.downloaded": "Vidéo téléchargée.",
  "video.preparingParts": "Préparation de la voix… {done}/{total}",
  "video.create": "Créer la vidéo",
  "video.download": "Télécharger",
  "video.downloadedIn": "Vidéo enregistrée dans {place}",
  "video.ready": "Vidéo prête · {quality}",
  "status.open": "Texte",
  "status.title": "Texte en statut",
  "status.close": "Fermer",
  "status.placeholder": "Écris ton texte…",
  "status.font": "Police : {font}",
  "status.fontTitle": "Police",
  "status.fontGroup": "Recommandées pour les citations",
  "status.elements": "Titre et marqueurs",
  "status.anchor": "Repère visuel",
  "status.anchor.none": "Aucun",
  "status.anchor.quote": "Guillemets",
  "status.anchor.line": "Ligne fine",
  "status.anchor.badge": "Étiquette de catégorie",
  "status.category": "Catégorie",
  "status.heading": "Titre",
  "status.markers": "Marqueurs",
  "status.marker.none": "Aucun",
  "status.marker.bullet": "Puces",
  "status.marker.dash": "Tirets",
  "status.marker.check": "Coches",
  "status.marker.number": "Numéros",
  "status.marker.quote": "Citation",
  "status.align.center": "Centré",
  "status.align.left": "Aligné à gauche",
  "status.align.right": "Aligné à droite",
  "status.colors": "Couleur du fond",
  "status.colorOk": "OK",
  "status.photo": "Photo",
  "status.photoFrame": "Cadrage",
  "status.photoChange": "Changer",
  "status.photoRemove": "Retirer",
  "status.photoFailed": "Cette photo n’a pas pu être ouverte.",
  "status.share": "Partager l’image",
  "status.making": "Création de l’image…",
  "status.failed": "L’image n’a pas pu être partagée.",
  "status.copied": "Image copiée.",
  "status.downloaded": "Image téléchargée.",
  "status.tooLong": "Texte trop long : la fin sera coupée.",
  "status.shareMany": "Partager {n} images",
  "status.makingMany": "Création de {n} images…",
  "status.failedMany": "Les images n’ont pas pu être partagées.",
  "status.downloadedMany": "Images téléchargées.",
  "status.screens": "Écrans",
  "status.screen": "Écran {n}",
  "status.screenAdd": "Nouvel écran",
  "status.screenRemove": "Supprimer l’écran {n}",
  "status.screenRemoved": "Écran supprimé.",
  "status.undo": "Annuler",
  "voice.stop": "Arrêter la lecture",
  "voice.player": "Lecture audio de la réponse",
  "voice.time": "{elapsed} sur {total}",
  "voice.download": "Télécharger l’audio",
  "voice.downloading": "Préparation de l’audio… {done}/{total}",
  "voice.downloaded": "Audio enregistré",
  "voice.downloadedIn": "Audio enregistré dans {place}",
  "voice.downloadFailed": "Impossible de préparer l’audio : réessayez.",
  "voice.share": "Partager l’audio",
  "voice.shareFailed": "Partage impossible : réessayez.",
  "aiChat.nodeRenewed": "Contexte renouvelé",
  "aiChat.newTopic": "Nouveau thème",
  "study.ai.copy": "Copier",
  "study.ai.copied": "Copié",
  "study.ai.edit": "Modifier",
  "study.ai.editing": "Modifier la question",
  "study.ai.cancelEdit": "Annuler la modification",
  "study.ai.questionActions": "Actions de la question",
  "verse.mark": "Marquer",
  "verse.unmark": "Démarquer",
  "verse.editMark": "Modifier la couleur",
  "verse.markDone": "Sélection marquée",
  "verse.keepOne": "Gardez au moins un verset, ou fermez avec Options",
  "verse.share": "Partager",
  "share.cardMore": "+ {n} versets ({range}) · suite dans Biblos",
  "share.cardMoreOne": "+ 1 verset ({range}) · suite dans Biblos",
  "verse.colorTitle": "Personnaliser la couleur",
  "color.title": "Couleur",
  "color.apply": "Appliquer",
  "passage.opening": "Ouverture du chapitre…",
  "passage.reloading": "Mise à jour du chapitre…",
  "passage.preparingBooks": "Préparation de la liste…",
  "passage.noVerses": "Aucun verset",
  "passage.empty": "Choisis un livre et un chapitre pour lire.",
  "color.modify": "Modifier",
  "color.wheel": "Roue de couleur",
  "color.wheelValue": "{hue} · {hex}",
  "color.slots": "Couleurs rapides",
  "color.zoom": "Zoom",
  "color.zoomIn": "Zoomer",
  "color.zoomOut": "Dézoomer",
  "color.slot": "Couleur rapide {n} · {color}",
  "color.slotEmpty": "Couleur rapide {n} · vide",
  "color.hue.white": "Blanc",
  "color.hue.lightGray": "Gris clair",
  "color.hue.gray": "Gris",
  "color.hue.black": "Noir",
  "color.hue.pink": "Rose",
  "color.hue.red": "Rouge",
  "color.hue.orange": "Orange",
  "color.hue.yellow": "Jaune",
  "color.hue.green": "Vert",
  "color.hue.cyan": "Cyan",
  "color.hue.blue": "Bleu",
  "color.hue.purple": "Violet",
  "word.placeholder": "Mot ou expression…",
  "word.aria": "Rechercher un mot ou une expression dans la Bible",
  "word.panel": "Recherche dans la Bible",
  "word.short": "Recherche",
  "word.ot": "Ancien",
  "word.nt": "Nouveau",
  "word.dc": "Deutéro.",
  "word.recents": "RÉCENTS",
  "word.suggestions": "SUGGESTIONS",
  "word.quoteTip": "Astuce : mettez une expression entre guillemets pour la trouver telle quelle, ex. « la vie éternelle ».",
  "word.filterBook": "Filtrer un livre…",
  "word.apply": "Appliquer ({n} passages)",
  "word.showAll": "Tout afficher ({n})",
  "word.partial": "{shown} sur {total} passages",
  "word.range": "{start}–{end} sur {total} passages",
  "word.count": "{n} passage(s)",
  "word.pagination": "Pagination des résultats",
  "word.page": "Page {n}",
  "word.empty": "Aucun passage trouvé",
  "word.emptyInBook":
    "Aucun résultat pour « {query} » dans {book}.",
  "word.outsideBook":
    "Aucun passage dans {book}. Affichage hors de ce livre.",
  "word.emptyBooks": "Aucun livre trouvé",
  "word.fuzzy":
    "Aucun résultat exact. Affichage des passages pour des termes proches.",
  "word.or":
    "Aucun verset avec tous les mots. Passages contenant une partie de votre recherche :",
  "word.unavailable": "Recherche indisponible",
};

const HT: Dict = {
  "shell.nav": "Navigasyon",
  "shell.home": "Akèy",
  "shell.plan": "Plan",
  "shell.bible": "Bib",
  "shell.profile": "Pwofil",
  "shell.admin": "Admin",
  "shell.ai": "IA",
  "shell.cards": "Kat",
  "shell.status": "Tèks",
  "cards.title": "Kat",
  "cards.create": "Kreye yon kat",
  "cards.remove": "Retire kat la",
  "cards.created": "Kat « {ref} » ajoute nan revizyon ou yo.",
  "cards.removed": "Kat « {ref} » retire.",
  "cards.removeConfirm": "Retire kat « {ref} » ? Pwogrè revizyon li ap pèdi.",
  "cards.summary": "{due} pou revize · {total} kat",
  "cards.reviewCount": "Revize ({count})",
  "cards.nothingDue": "Anyen pou revize kounye a. Pwochen revizyon nan {when}.",
  "cards.empty": "Pa gen kat. Nan Bib la, touche yon vèsè epi ikòn Kat la pou aprann li pa kè.",
  "cards.group.due": "Pou revize",
  "cards.group.later": "Pita",
  "cards.status.new": "Nouvo",
  "cards.status.due": "Pou revize",
  "cards.status.in": "Nan {when}",
  "cards.open": "Louvri nan Bib la",
  "cards.reset": "Rekòmanse",
  "cards.delete": "Retire",
  "cards.more": "Opsyon kat {ref}",
  "cards.recite": "Resite vèsè a pa kè, epi verifye.",
  "cards.hint": "Endis",
  "cards.show": "Montre vèsè a",
  "cards.textUnavailable": "Tèks la pa disponib pou vèsyon sa a.",
  "cards.gradeQuestion": "Kijan ou te sonje l ?",
  "cards.grade.again": "Ankò",
  "cards.grade.hard": "Difisil",
  "cards.grade.good": "Bon",
  "cards.grade.easy": "Fasil",
  "cards.progress": "Kat {n} sou {total}",
  "cards.done": "Sesyon an fini",
  "cards.doneSummary": "{count} revizyon fèt. Kat yo ap tounen nan bon moman pou ou kenbe yo lontan.",
  "cards.backToDeck": "Tounen nan kat yo",
  "cards.endSession": "Kanpe revizyon an",
  "cards.unit.min": "min",
  "cards.unit.hour": "è",
  "cards.unit.day": "j",
  "cards.unit.month": "mwa",
  "cards.unit.year": "an",
  "aiChat.menu": "Konvèsasyon",
  "aiChat.greeting": "Yon kesyon sou Bib la ?",
  "aiChat.greetingHint": "Mande sa ou vle : IA a reponn sou baz Ekriti a.",
  "aiChat.placeholder": "Ekri bay Biblos IA…",
  "aiChat.openPassage": "Louvri {ref} nan Bib la",
  "aiHistory.title": "Biblos IA",
  "aiHistory.new": "Nouvo konvèsasyon",
  "aiHistory.more": "Opsyon pou {ref}",
  "aiHistory.tab.active": "Konvèsasyon",
  "aiHistory.tab.archived": "Achive",
  "aiHistory.tab.verses": "Etid vèsè",
  "aiHistory.emptyVerses":
    "Pa gen etid vèsè ankò. Touche yon vèsè nan Bib la, apre « Etid », pou poze IA a kesyon.",
  "aiHistory.group.today": "Jodi a",
  "aiHistory.group.week": "7 dènye jou",
  "aiHistory.group.month": "30 dènye jou",
  "aiHistory.group.older": "Pi ansyen",
  "aiHistory.archive": "Achive",
  "aiHistory.unarchive": "Retire nan achiv",
  "aiHistory.delete": "Efase",
  "aiHistory.deleteConfirm": "Efase konvèsasyon « {ref} » ? Ou p ap ka anile sa.",
  "aiHistory.empty": "Poko gen konvèsasyon.",
  "aiHistory.emptyArchived": "Pa gen konvèsasyon achive.",
  "aiHistory.data": "Done ak memwa",
  "aiHistory.dataOn": "Pèsonalizasyon aktive",
  "aiHistory.dataOff": "Pèsonalizasyon dezaktive",
  "aiHistory.personalize": "Pèsonalize ak aktivite mwen",
  "aiHistory.personalizeHint": "Tout aktivite ou (abitid lekti, souliyaj, nòt, plan, rechèch, ansyen konvèsasyon) ak memwa IA a ale ak kesyon ou yo ; IA a resevwa sèlman sa ki itil pou chak kesyon, epi li pa raple w li nan chak repons.",
  "aiHistory.seen.title": "Sa IA a wè",
  "aiHistory.seen.none": "Poko gen aktivite : li, souliye oswa pran nòt, IA a ap konsidere yo.",
  "aiHistory.seen.readings": "Chapit li",
  "aiHistory.seen.opened": "Chapit louvri (lekti pa verifye)",
  "aiHistory.seen.highlights": "Vèsè souliye",
  "aiHistory.seen.notes": "Nòt",
  "aiHistory.seen.plans": "Plan lekti",
  "aiHistory.seen.searches": "Rechèch",
  "aiHistory.seen.conversations": "Konvèsasyon IA",
  "aiHistory.seen.memories": "Souvni IA a",
  "aiHistory.memory.title": "Memwa IA a",
  "aiHistory.memory.habits": "Abitid lekti ou — jou lekti : {days} · seri kounye a : {streak} · Bib la ou pakouri : {percent} %",
  "aiHistory.memory.none": "IA a ap kenbe isit la sa li aprann sou ou nan konvèsasyon yo (objektif, fason ou etidye…). Ou ka efase tout.",
  "aiHistory.memory.forget": "Bliye : {text}",
  "aiHistory.memory.forgetShort": "Bliye",
  "aiHistory.memory.clear": "Bliye tout",
  "aiHistory.memory.clearConfirm": "Efase memwa IA a (abitid lekti ak souvni) sou tout aparèy ou yo ? Lekti, nòt ak konvèsasyon ou yo rete.",
  "aiHistory.privacy": "Istorik la anrejistre sou aparèy sa a epi li senkronize ak kont Biblos ou. Kesyon ou yo, chapit ki louvri nan Bib la, ak rezime aktivite ou si pèsonalizasyon an aktive, ale bay IA a (xAI) sèlman pou jwenn yon repons.",
  "shell.fullscreen": "Plen ekran",
  "shell.askAi": "Mande IA a",
  "shell.askAiDrag": "Mande IA a · rale l (oswa flèch yo) pou deplase l",
  "shell.exitFullscreen": "Sòti nan plen ekran",
  "pull.idle": "Rale pou relanse",
  "pull.release": "Lage pou relanse",
  "pull.relaunching": "Ap relanse…",
  "shell.fullscreenHintTitle": "Plen ekran",
  "shell.fullscreenHintTouch": "Touche {icon} pou soti",
  "shell.fullscreenHintKeys": "Echap oswa {icon} pou soti",
  "common.close": "Fèmen",
  "common.retry": "Eseye ankò",
  "common.back": "Tounen",
  "common.clear": "Efase",
  "common.confirm": "Konfime ?",
  "common.cancel": "Anile",
  "common.reload": "Rechaje",
  "common.error": "Gen yon erè ki rive",
  "common.loading": "Ap chaje…",
  "common.book": "Liv",
  "common.chapters": "Chapit",
  "home.greeting.morning": "Bonjou",
  "home.greeting.afternoon": "Bonswa",
  "home.greeting.evening": "Bonswa",
  "home.continue": "Kontinye lekti",
  "home.openBible": "Louvri Bib la",
  "home.dailyVerse": "Vèsè jodi a",
  "home.share": "Pataje",
  "home.plans": "Plan lekti",
  "home.resumePlan": "Rekòmanse",
  "home.discoverPlans": "Dekouvri plan yo",
  "home.read": "Li",
  "home.seeAll": "Wè tout",
  "home.days": "{done}/{total} jou",
  "home.plansEmpty": "Chwazi yon parcours nan onglet Plan la.",
  "home.browsePlans": "Gade plan yo",
  "plan.title": "Plan",
  "plan.discover": "Dekouvri",
  "plan.myPlans": "Plan mwen",
  "plan.findPlans": "Dekouvri",
  "plan.dayOf": "Jou {done} sou {total}",
  "plan.daysCount": "{total} jou",
  "plan.passageOf": "Pasaj {done} sou {total}",
  "plan.passagesCount": "{total} pasaj",
  "plan.passages": "Pasaj",
  "bible.planPassage": "Pasaj {n}",
  "plan.passagesToRead": "Pasaj pou li",
  "plan.nextPassage": "Pasaj swivan",
  "plan.passageMarkDone": "Make pasaj la li",
  "plan.passageMarked": "Pasaj la make li",
  "plan.byAi": "Kreye ak IA",
  "plan.delete": "Efase plan sa a",
  "plan.deleteConfirm": "Efase « {title} » ak pwogrè li ?",
  "study.ai.planCreated": "Plan kreye",
  "study.ai.planMeta": "{count} pasaj",
  "study.ai.planStages": "{stages} etap",
  "study.ai.planOpen": "Louvri plan an",
  "study.ai.planGone": "Plan sa a efase.",
  "plan.mineEmpty": "Ou poko gen plan an kou.",
  "plan.continue": "Kontinye",
  "plan.review": "Revize",
  "plan.returnToPlans": "Plan",
  "plan.stages": "Etap",
  "plan.days": "Jou",
  "plan.today": "Jodi a",
  "plan.nudge.behindTitle": "{n} jou pou rattrape",
  "plan.nudge.behindLead": "Anyen ou te li pa pèdi. « Reprann isit » rekòmanse nan jou {jour} jodi a ; « Repati » ajoute yon lekti chak jou jiskaske ou rattrape.",
  "plan.nudge.resumeTitle": "Reprann plan sa a ?",
  "plan.nudge.resumeLead": "Dènye lekti a gen {n} jou. « Reprann isit » rekòmanse nan jou {jour} jodi a, san pèdi anyen.",
  "plan.nudge.resume": "Reprann isit",
  "plan.nudge.spread": "Repati",
  "plan.nudge.dismiss": "Pita",
  "plan.catchUp.left": "Rattrapaj : ankò {n} lekti jodi a",
  "plan.catchUp.done": "Rattrapaj : objektif jodi a fèt",
  "plan.dayReading": "Lekti jou a",
  "plan.dayPassage": "Pasaj jou a",
  "plan.empty": "Pa gen plan disponib",
  "plan.resume": "Rekòmanse",
  "plan.start": "Kòmanse",
  "plan.inProgress": "An kou",
  "plan.progressLabel": "Pwogrè plan an",
  "plan.all": "Tout plan yo",
  "plan.emptyHint": "Parcours gide yo ap parèt isit lè yo pibliye.",
  "plan.emptyPublishedHint":
    "Pa gen parcours pibliye pou kounye a. Verifye koneksyon an oswa eseye ankò.",
  "plan.catalogError": "Katalòg pa disponib",
  "plan.catalogErrorHint": "Pa kapab chaje plan yo pou kounye a.",
  "plan.offline": "Plan offline",
  "plan.offlineHint":
    "Katalòg la pa konfigire sou aparèy sa a. Ou ka toujou louvri Bib la.",
  "plan.retry": "Eseye ankò",
  "plan.firebaseMissing":
    "Firebase pa nan build sa a. Rekompile APK a ak VITE_FIREBASE_* nan .env.",
  "profile.title": "Pwofil",
  "profile.history": "Istorik",
  "profile.clearHistory": "Efase",
  "profile.clearHistoryConfirm": "Konfime ?",
  "profile.signIn": "Konekte",
  "profile.signOut": "Dekonekte",
  "profile.connectAccount": "Konekte yon kont",
  "auth.offlineRequired":
    "Ou bezwen entènèt pou konekte. Verifye rezo a epi eseye ankò.",
  "auth.loginFailed": "Koneksyon an echwe.",
  "profile.tab.account": "Kont",
  "profile.tab.prefs": "Preferans",
  "profile.tab.storage": "Depo",
  "profile.tab.history": "Istorik",
  "profile.tab.admin": "Admin",
  "profile.account": "Kont",
  "auth.titleUpgrade": "Sove etid mwen yo",
  "auth.titleSoftGate": "Kenbe souliyman ou yo",
  "auth.leadUpgrade":
    "Konekte ak Google pou senkwonize mak, nòt ak plan ant aparèy ou yo.",
  "auth.leadSoftGate":
    "An mòd envite, ou ka make jiska 10 vèsè sou aparèy sa a. Konekte Google pou kontinye epi jwenn souliyman ou yo tout kote.",
  "auth.google": "Kontinye ak Google",
  "auth.lastUsed": "Dènye koneksyon",
  "auth.continueAs": "Kontinye kòm {name}",
  "auth.otherAccount": "Sèvi ak yon lòt kont",
  "auth.forgetAccount": "Bliye kont sa a sou aparèy sa a",
  "auth.or": "oswa",
  "auth.email": "Imèl",
  "auth.password": "Modpas",
  "auth.signIn": "Konekte",
  "auth.register": "Kreye yon kont",
  "auth.sendLink": "Voye lyen an",
  "auth.createAccount": "Kreye yon kont",
  "auth.forgotPassword": "Modpas bliye ?",
  "auth.backToSignIn": "Retounen nan koneksyon",
  "auth.later": "Pita",
  "auth.resetSent":
    "Imèl reyinisyalizasyon voye. Tcheke bwat resepsyon ou.",
  "auth.errorEmail": "Antre imèl ou.",
  "auth.errorPassword": "Modpas : omwen 6 karaktè.",
  "auth.showPassword": "Montre modpas la",
  "auth.hidePassword": "Kache modpas la",
  "auth.error.generic": "Koneksyon pa posib. Eseye ankò nan yon ti moman.",
  "auth.error.invalidCredential": "Imèl oswa modpas pa kòrèk.",
  "auth.error.wrongPassword": "Modpas pa kòrèk.",
  "auth.error.userNotFound": "Pa gen kont pou imèl sa a.",
  "auth.error.emailInUse": "Imèl sa a deja mare ak yon kont.",
  "auth.error.weakPassword":
    "Modpas twò fèb (omwen 6 karaktè).",
  "auth.error.tooManyRequests":
    "Twòp esè. Eseye ankò pita.",
  "auth.error.network": "Rezo pa disponib. Verifye koneksyon ou.",
  "auth.error.popupClosed": "Koneksyon anile.",
  "auth.error.missingToken":
    "Koneksyon Google pa konplè (jeton manke). Verifye google-services.json nan APK la.",
  "auth.error.nativeConfig":
    "Google Sign-In mal konfigire (SHA-1/256 oswa google-services.json). Verifye Firebase Console.",
  "auth.signOutConfirm":
    "Done senkwonize yo rete an sekirite nan nwaj la epi y ap tounen nan pwochen koneksyon. Y ap retire nan aparèy sa a.",
  "auth.signOutConfirmOffline":
    "Ou offline: modifikasyon ki poko voye yo ka pèdi.",
  "auth.signOutConfirmAction": "Dekonekte nan aparèy sa a",
  "onboarding.welcomeTitle": "Byenveni",
  "onboarding.welcomeLead":
    "Konfime oswa ajiste non ou. Kont ou senkwonize done yo ant aparèy.",
  "onboarding.fullName": "Non konplè",
  "onboarding.errorName": "Antre non konplè ou pou kontinye.",
  "onboarding.submit": "Kontinye",
  "onboarding.cancel": "Anile",
  "toast.offline": "Offline — tout rete anrejistre sou aparèy sa a.",
  "toast.markSaved": "Souliyman anrejistre",
  "profile.theme": "Tèm",
  "profile.settings": "Preferans",
  "profile.language": "Lang",
  "profile.langFr": "Français",
  "profile.langHt": "Kreyòl",
  "profile.themeLight": "Klè",
  "profile.themeDark": "Fènwa",
  "profile.themeSystem": "Sistèm",
  "profile.storage": "Depo",
  "profile.storageCache": "Cache",
  "profile.download": "Telechaje",
  "profile.ready": "Pare",
  "profile.historyEmpty": "Pa gen lekti anrejistre pou kounye a.",
  "profile.marks": "Souliyman",
  "profile.marksEmpty": "Pa gen vèsè souliye pou kounye a.",
  "profile.calculating": "Ap kalkile…",
  "storage.used": "{used} itilize",
  "storage.ofQuota": "sou {quota} disponib sou aparèy sa a",
  "storage.offlineFiles": "Fichye san entènèt (app ak Bib)",
  "storage.appData": "Endèks rechèch ak done app la",
  "storage.offlineTitle": "Bib san entènèt",
  "storage.s21Books": "{n}/{total} liv disponib san entènèt",
  "storage.bundled": "Enkli nan app la",
  "storage.ht98Ready": "Disponib san entènèt",
  "storage.ht98Missing": "Poko anrejistre",
  "storage.offlineHint": "Lè ou gen koneksyon, Bib yo kenbe otomatikman sou aparèy la (sof an mòd ekonomi done); liv ou li yo toujou kenbe.",
  "storage.manageTitle": "Jere",
  "storage.protected": "Depo pwoteje",
  "storage.protectedHint": "Navigatè a p ap efase l pou kont li",
  "storage.protect": "Pwoteje depo a",
  "storage.unprotectedHint": "San pwoteksyon, navigatè a ka efase Bib san entènèt yo si li manke plas",
  "storage.clearCache": "Vide kach la",
  "storage.clearHint": "Bib san entènèt ak referans kwaze",
  "storage.frees": "Libere {size}",
  "storage.cleared": "Kach la vide",
  "storage.clearConfirm": "Bib san entènèt yo ap anrejistre ankò nan pwochen lekti (fòk ou gen entènèt).",
  "storage.clearAction": "Vide",
  "storage.personalSafe": "Souliyaj, nòt, plan ak istorik ou yo pa janm efase ak aksyon sa a.",
  "profile.guestSaveTitle": "Sove etid mwen yo",
  "profile.guestSaveLead":
    "Konekte Google pou senkwonize mak, nòt ak plan ou yo.",
  "profile.quotaHint":
    "{used}/{total} souliyman — konekte yon kont pou kontinye san pwoblèm",
  "profile.saveName": "Anrejistre",
  "profile.connectedAccount": "Kont konekte",
  "profile.group.about": "Konsènan",
  "profile.aboutTagline":
    "Li, etidye e medite Bib la — menm san entènèt.",
  "profile.aboutAppVersion": "Vèsyon aplikasyon an",
  "profile.aboutTexts": "Tèks biblik yo",
  "profile.aboutMadeWith": "Fèt ak swen pou lekti chak jou.",
  "sync.synced": "Aktivite yo anrejistre",
  "sync.pending": "Ap anrejistre…",
  "sync.offline": "San entènèt · kenbe sou aparèy la",
  "sync.title": "Senkronizasyon",
  "sync.now": "Senkronize kounye a",
  "sync.lastSynced": "Dènye senkronizasyon : {when}",
  "sync.never": "Poko senkronize",
  "sync.offlineDetail": "San entènèt · aktivite ou yo ap voye lè rezo a tounen",
  "sync.scope": "Souliyaj, nòt, pwogrè plan yo ak istorik la senkronize ant aparèy ou yo.",
  "profile.aboutUpdates": "Enstalasyon ak mizajou",
  "profile.aboutInstalled": "App la enstale",
  "profile.aboutInstallBrowserHint": "Louvri meni navigatè a epi chwazi « Enstale app ».",
  "profile.aboutUpToDate": "Ou gen dènye vèsyon an",
  "profile.aboutCheckUpdate": "Chèche yon mizajou",
  "profile.aboutChecking": "Ap verifye…",
  "profile.deleteAccount": "Efase kont mwen",
  "profile.deleteAccountConfirm":
    "Bib S21/HT98 yo ap rete sou aparèy la. Done nwaj ak lokal pèsonèl yo ap efase.",
  "profile.deleteAccountAction": "Konfime efasman an",
  "profile.accountNameWithBadge": "{name} (Abòne)",
  "history.title": "Istorik",
  "history.empty": "Pa gen lekti anrejistre pou kounye a.",
  "history.recent": "Chapit ki louvri dènyèman",
  "history.clearAll": "Efase tout",
  "history.clearAllConfirm": "Efase tout istorik lekti a ?",
  "history.delete": "Efase",
  "history.close": "Fèmen istorik la",
  "history.count": "{n} lekti",
  "history.countOne": "{n} lekti",
  "bible.searchWord": "Chèche yon mo nan Bib la",
  "bible.history": "Istorik",
  "bible.prevChapter": "Chapit anvan",
  "bible.nextChapter": "Chapit apre",
  "bible.chapters": "Chapit",
  "bible.chapterN": "Chapit {n}",
  "bible.readingMinutes": "{n} min lekti",
  "bible.bookChapter": "Liv ak chapit",
  "bible.nav": "Navigasyon biblik",
  "bible.menu": "Meni",
  "bible.menuBible": "Meni Bib",
  "bible.version": "Vèsyon",
  "bible.versionGroup": "Vèsyon Bib la",
  "bible.versionUnavailable": "{version} pa disponib kounye a. Eseye ankò.",
  "bible.versionOffline": "San entènèt : {version} poko anrejistre sou aparèy sa a. Konekte yon fwa pou anrejistre l.",
  "bible.versionBookMissing": "{book} pa nan {version} — lekti a kontinye nan {place}.",
  "bible.tools": "Zouti",
  "bible.offlineReady": "Bib offline",
  "bible.offlineDownload": "Telechaje offline",
  "bible.fontSize": "Gwosè tèks",
  "bible.fontSmaller": "Redwi gwosè tèks la",
  "bible.fontLarger": "Ogmante gwosè tèks la",
  "bible.text": "Tèks",
  "bible.fontChoose": "Polis",
  "bible.align": "Aliyman",
  "bible.alignLeft": "Agòch",
  "bible.alignJustify": "Jistifye",
  "bible.display": "Afiche",
  "bible.displayParagraphs": "Paragraf",
  "bible.displayVerses": "Vèsè",
  "bible.font.literata.label": "Literata",
  "bible.font.literata.desc": "Lekti dijital",
  "bible.font.fraunces.label": "Fraunces",
  "bible.font.fraunces.desc": "Akèyisan",
  "bible.font.playfair.label": "Playfair",
  "bible.font.playfair.desc": "Editoryal",
  "bible.font.azurio.label": "Azurio",
  "bible.font.azurio.desc": "Kontanporen",
  "bible.planProgress": "Pwogrè plan an",
  "bible.planPrev": "Pasaj anvan nan plan an",
  "bible.planNext": "Pasaj apre nan plan an",
  "bible.planStage": "Etap {n}",
  "bible.planDay": "Jou {n}",
  "bible.audioPlayer": "Lektè odyo",
  "plan.personalNote": "Nòt pèsonèl",
  "plan.personalNoteLead":
    "Nòt pèsonèl — ajoute yon refleksyon (opsyonèl).",
  "plan.personalNoteHint": "Opsyonèl · andeyò parcours lekti a",
  "plan.personalNoteDone": "Ekri",
  "plan.personalNoteSave": "Anrejistre",
  "plan.readerNoteLead":
    "Jou a fini — ajoute yon refleksyon (opsyonèl).",
  "plan.readerNoteLeadStage":
    "Etap la fini — ajoute yon nòt pèsonèl (opsyonèl).",
  "plan.completeTitle": "Plan fini",
  "plan.completeLead":
    "Ou fini tout parcours la. Ou ka li l ankò lè ou vle.",
  "offline.title": "Chapit offline pa disponib",
  "offline.lead":
    "Chapit sa a dwe telechaje pou lekti san koneksyon. Mak ou yo ak pwogrè a rete sou aparèy la.",
  "offline.reconnectTitle": "Koneksyon nesesè pou telechaje",
  "offline.reconnectLead":
    "Vèsyon sa a poko disponib offline. Rekonekte pou telechaje li ; apre sa lekti ak rechèch ap mache san rezo.",
  "offline.downloading": "Ap telechaje…",
  "offline.waiting": "Ap tann koneksyon",
  "offline.downloadCta": "Telechaje Bib la offline",
  "swUpdate.title": "Nouvo vèsyon",
  "swUpdate.lead": "Gen yon mizajou pare pou enstale.",
  "swUpdate.cta": "Mete ajou",
  "pwaInstall.title": "Enstale app Biblos",
  "pwaInstall.lead":
    "Ajoute Biblos nan ekran dakèy pou ouvri li tankou yon aplikasyon.",
  "pwaInstall.apkLead":
    "Telechaje APK Android pou enstale Biblos deyò navigatè a.",
  "pwaInstall.iosLead":
    "Pe Partaje, epi « Ajoute nan Ekran Dakèy ».",
  "pwaInstall.cta": "Enstale app",
  "pwaInstall.apkCta": "Telechaje app (APK)",
  "pwaInstall.busy": "Ap enstale…",
  "searchBooks.title": "Liv",
  "searchBooks.back": "Tounen nan liv yo",
  "searchBooks.close": "Fèmen",
  "searchBooks.placeholder": "Jenèz, Sòm, Jan…",
  "searchBooks.search": "Chèche yon liv",
  "searchBooks.empty": "Pa gen liv",
  "searchBooks.chapters": "Chapit",
  "searchBooks.chAbbr": "{n} ch.",
  "searchBooks.chaptersCount": "{n} chapit",
  "study.title": "Etid",
  "study.close": "Fèmen etid la",
  "study.context": "Kontèks",
  "study.refs": "Referans",
  "study.crossRefs": "Referans kwa",
  "study.application": "Aplikasyon",
  "study.notes": "Nòt",
  "study.tabs": "Seksyon etid",
  "study.notesLabel": "Nòt mwen",
  "study.contextEmpty": "Kontèks istorik pa disponib pou vèsè sa a.",
  "study.appEmpty": "Aplikasyon pratik ap vini pou pasaj sa a.",
  "study.refsEmpty": "Pa gen referans kwa pou vèsè sa a.",
  "study.notesPlaceholder": "Ekri yon nòt pèsonèl…",
  "study.notesSaved": "Anrejistre · sync si konekte",
  "study.notesDraft": "Brouiyon lokal",
  "study.loadError": "Erè chajman",
  "study.refUnavailable": "Tèks pasaj sa a pa disponib pou vèsyon sa a.",
  "study.goToPassage": "Ale nan vèsè a",
  "study.goToChapter": "Ale nan chapit la",
  "study.returnToVerse": "Tounen nan referans yo",
  "study.returnToLabel": "Tounen nan {label}",
  "study.returnStackDepth": "{n} nivo nan chèn etid la",
  "study.dismissStudyJump": "Kite chèn etid la",
  "study.prevMark": "Make anvan an",
  "study.nextMark": "Pwochen make a",
  "study.prevReading": "Lekti anvan an",
  "study.nextReading": "Pwochen lekti a",
  "verse.actions": "Aksyon vèsè",
  "verse.passageOptions": "Options",
  "verse.selectTitle": "Vèsè",
  "verse.tabVerse": "Vèsè",
  "verse.tabRefs": "Referans",
  "verse.tabStudy": "Etid",
  "study.ai.kicker": "Etid ak IA",
  "study.ai.demo": "Demonstrasyon : kontni egzanp, IA a poko konekte.",
  "study.ai.empty": "Poze kesyon ou sou pasaj sa a : IA a reponn sou baz Bib la.",
  "study.ai.stage.reading": "Lekti kesyon ou a…",
  "study.ai.stage.scripture": "N ap chèche referans biblik yo…",
  "study.ai.stage.writing": "Redaksyon repons lan…",
  "study.ai.stage.deep": "Refleksyon apwofondi — yon kesyon ki rich bezwen yon ti tan anplis…",
  "study.ai.elapsed": "{seconds} s",
  "study.ai.error": "Nou pa t ka jwenn repons lan. Poze kesyon an ankò.",
  "study.ai.err.unavailable": "Etid ak IA a poko disponib.",
  "study.ai.err.busy": "Sèvis la chaje anpil : eseye ankò nan yon ti moman.",
  "study.ai.err.retryIn": "Twòp demann : eseye ankò nan {time}.",
  "study.ai.waitOffline": "Pa gen rezo — kesyon an ap pati depi rezo a tounen.",
  "study.ai.retryIn": "N ap eseye ankò nan {seconds} s…",
  "study.ai.err.rateLimited": "Twòp demann : eseye ankò nan kèk minit.",
  "study.ai.err.invalid": "Pasaj la twò long oswa li pa valab : chwazi mwens vèsè.",
  "study.ai.err.network": "Pa gen koneksyon : tcheke rezo a epi eseye ankò.",
  "study.ai.err.forbidden": "Aksè rezève pou administratè a : rekonekte w.",
  "study.ai.askLabel": "Poze yon kesyon sou pasaj sa a",
  "study.ai.askPlaceholder": "Egz. : poukisa mo sa a olye yon lòt ?",
  "study.ai.ask": "Mande",
  "study.ai.retry": "Eseye ankò",
  "study.ai.chip.explain": "Esplike",
  "study.ai.chip.explainQuestion": "Esplike {ref}",
  "study.ai.chip.paraphrase": "Parafraze",
  "study.ai.chip.paraphraseQuestion": "Parafraze {ref}",
  "study.ai.followUps": "Sijesyon",
  "study.ai.continue": "Kontinye",
  "study.ai.continuing": "Rès repons lan ap vini…",
  "study.ai.remote": "Repons lan ap vini sou yon lòt aparèy…",
  "study.ai.truncated": "Repons lan long, li koupe la a.",
  "study.ai.stop": "Kanpe repons lan",
  "study.ai.stopped": "Repons lan kanpe.",
  "study.ai.retrying": "N ap eseye ankò…",
  "study.ai.meta": "{version} · Repons IA fè, tcheke l nan Bib la",
  "study.ai.quoteMore": "Wè tout pasaj la",
  "study.ai.quoteLess": "Redui",
  "study.ai.slow": "Sa pran plis tan pase dabitid… repons lan ap kontinye.",
  "study.ai.partial": "Repons lan pa fini. {reason}",
  "aiChat.outline": "Somè",
  "aiChat.jumpLatest": "Nouvo repons",
  "aiChat.askAbout": "Mande sou sa",
  "aiChat.askAboutPrompt": "Sou « {quote} » : {question}",
  "aiChat.askAboutDefault": "esplike m pasaj sa a.",
  "aiChat.askAboutPlaceholder": "Kesyon ou sou ekstrè sa a…",
  "aiChat.quoteRemove": "Retire ekstrè a",
  "voice.dictate": "Dikte",
  "voice.listening": "M ap koute w…",
  "voice.transcribing": "Transkripsyon…",
  "voice.stopDictation": "Fini dikte a",
  "voice.cancelDictation": "Anile dikte a",
  "voice.listen": "Koute",
  "voice.pause": "Poz",
  "voice.resume": "Kontinye",
  "voice.loading": "N ap prepare…",
  "voice.error.network": "Pa gen entènèt : dikte ak koute pa disponib.",
  "voice.error.busy": "Sèvis vokal la okipe : eseye ankò.",
  "voice.error.forbidden": "Vwa a rezève pou kont ki otorize.",
  "voice.error.empty": "M pa tande anyen : eseye ankò.",
  "voice.error.denied": "Mikwo a refize : otorize l nan paramèt yo.",
  "voice.error.unsupported": "Dikte pa disponib sou aparèy sa a.",
  "voice.error.failed": "Vwa a pa disponib kounye a.",
  "study.ai.certainty.clear": "Klè nan tèks la",
  "study.ai.certainty.debated": "Diskite",
  "study.ai.certainty.undefined": "Tèks la pa defini l",
  "study.ai.certainty.clearHint": "Tèks la di l klèman",
  "study.ai.certainty.debatedHint": "Kretyen serye li tèks sa a yon lòt jan",
  "study.ai.certainty.undefinedHint": "Tèks la pa tranche kesyon sa a",
  "voice.autoSend": "Voye otomatik nan {s} s",
  "voice.autoSendSr": "Tèks dikte : l ap voye otomatik nan 10 segonn si ou pa chanje anyen.",
  "voice.discardDictated": "Anile tèks ou dikte a",
  "voice.settings": "Vwa",
  "voice.autoplay": "Lekti otomatik",
  "voice.autoplayHint": "Li chak nouvo repons depi li fin ekri.",
  "voice.normalize": "Nòmalize vwa a",
  "voice.normalizeHint": "Menm volim de yon fraz a lòt, san pik, menm nan odyo ou telechaje a.",
  "voice.rate": "Vitès lekti",
  "voice.rateReset": "Retounen nan vitès nòmal",
  "voice.mix": "Jwe ansanm ak lòt son yo",
  "voice.mixHint": "Vwa a pase sou mizik la oswa yon lòt app olye l mete l an poz.",
  "voice.effect": "Efè vwa",
  "voice.effectNote": "Touche yon efè pou koute l. Pou koute nan app la ; odyo ou telechaje a rete san efè.",
  "voice.effectSample": "Paske Bondye sitèlman renmen lemonn, li bay sèl Pitit li a.",
  "voice.effect.none": "Okenn",
  "voice.effect.none.hint": "Vwa a jan l ye a",
  "voice.effect.podcast": "Podcast",
  "voice.effect.podcast.hint": "Cho epi pre, tankou nan radyo",
  "voice.effect.clarity": "Klète",
  "voice.effect.clarity.hint": "Pi klè sou yon ti opalè oswa nan bri",
  "voice.effect.sanctuary": "Sanktiyè",
  "voice.effect.sanctuary.hint": "Ti eko legliz",
  "voice.choose": "Chwazi yon vwa",
  "voice.accentNote": "Touche yon vwa pou chwazi l epi koute l. Yo fèt anvan pou anglè : aksan an chanje.",
  "voice.default": "Pa defo",
  "voice.previewPlaying": "Ekstrè ap jwe · touche pou kanpe",
  "voice.sample": "Bonjou, mwen se {name}. Se pou lapè Seyè a avèk ou.",
  "voice.rowAuto": "Lekti otomatik · {name}",
  "voice.rowManual": "Vwa : {name}",
  "voice.prevBlock": "Paragraf anvan an",
  "voice.nextBlock": "Paragraf apre a",
  "voice.blockHint": "Koute apati la a",
  "video.open": "Videyo",
  "video.title": "Videyo pou pataje",
  "video.close": "Fèmen",
  "video.preview": "Apèsi videyo a",
  "video.preparing": "N ap prepare vwa a…",
  "video.retry": "Eseye ankò",
  "video.play": "Jwe apèsi a",
  "video.pause": "Poz",
  "video.share": "Pataje videyo a",
  "video.making": "N ap fè videyo a… {percent} %",
  "video.unsupported": "Aparèy sa a pa ka fè videyo a.",
  "video.failed": "Nou pa t ka fè videyo a.",
  "video.shareFailed": "Pataj la pa mache.",
  "video.downloaded": "Videyo a telechaje.",
  "video.preparingParts": "N ap prepare vwa a… {done}/{total}",
  "video.create": "Fè videyo a",
  "video.download": "Telechaje",
  "video.downloadedIn": "Videyo a anrejistre nan {place}",
  "video.ready": "Videyo a pare · {quality}",
  "status.open": "Tèks",
  "status.title": "Tèks an estati",
  "status.close": "Fèmen",
  "status.placeholder": "Ekri tèks ou…",
  "status.font": "Polis: {font}",
  "status.fontTitle": "Polis",
  "status.fontGroup": "Rekòmande pou sitasyon",
  "status.elements": "Tit ak makè",
  "status.anchor": "Repè vizyèl",
  "status.anchor.none": "Okenn",
  "status.anchor.quote": "Gimè",
  "status.anchor.line": "Liy fen",
  "status.anchor.badge": "Etikèt kategori",
  "status.category": "Kategori",
  "status.heading": "Tit",
  "status.markers": "Makè",
  "status.marker.none": "Okenn",
  "status.marker.bullet": "Pwen",
  "status.marker.dash": "Tirè",
  "status.marker.check": "Tchèk",
  "status.marker.number": "Nimewo",
  "status.marker.quote": "Sitasyon",
  "status.align.center": "Nan mitan",
  "status.align.left": "Aliyen agoch",
  "status.align.right": "Aliyen adwat",
  "status.colors": "Koulè fon an",
  "status.colorOk": "OK",
  "status.photo": "Foto",
  "status.photoFrame": "Kadraj",
  "status.photoChange": "Chanje",
  "status.photoRemove": "Retire",
  "status.photoFailed": "Nou pa t ka louvri foto sa a.",
  "status.share": "Pataje imaj la",
  "status.making": "N ap fè imaj la…",
  "status.failed": "Nou pa t ka pataje imaj la.",
  "status.copied": "Imaj la kopye.",
  "status.downloaded": "Imaj la telechaje.",
  "status.tooLong": "Tèks la twò long: fen an ap koupe.",
  "status.shareMany": "Pataje {n} imaj",
  "status.makingMany": "N ap fè {n} imaj…",
  "status.failedMany": "Nou pa t ka pataje imaj yo.",
  "status.downloadedMany": "Imaj yo telechaje.",
  "status.screens": "Ekran yo",
  "status.screen": "Ekran {n}",
  "status.screenAdd": "Nouvo ekran",
  "status.screenRemove": "Efase ekran {n}",
  "status.screenRemoved": "Ekran efase.",
  "status.undo": "Anile",
  "voice.stop": "Kanpe lekti a",
  "voice.player": "Lekti odyo repons lan",
  "voice.time": "{elapsed} sou {total}",
  "voice.download": "Telechaje odyo a",
  "voice.downloading": "N ap prepare odyo a… {done}/{total}",
  "voice.downloaded": "Odyo a anrejistre",
  "voice.downloadedIn": "Odyo a anrejistre nan {place}",
  "voice.downloadFailed": "Pa ka prepare odyo a : eseye ankò.",
  "voice.share": "Pataje odyo a",
  "voice.shareFailed": "Pa ka pataje : eseye ankò.",
  "aiChat.nodeRenewed": "Kontèks renouvle",
  "aiChat.newTopic": "Nouvo tèm",
  "study.ai.copy": "Kopye",
  "study.ai.copied": "Kopye !",
  "study.ai.edit": "Modifye",
  "study.ai.editing": "Modifye kesyon an",
  "study.ai.cancelEdit": "Anile modifikasyon an",
  "study.ai.questionActions": "Aksyon kesyon an",
  "verse.mark": "Make",
  "verse.unmark": "Demake",
  "verse.editMark": "Modifye koulè a",
  "verse.markDone": "Seleksyon make",
  "verse.keepOne": "Kenbe omwen yon vèsè, oswa fèmen ak Options",
  "verse.share": "Pataje",
  "share.cardMore": "+ {n} vèsè ({range}) · kontinye nan Biblos",
  "share.cardMoreOne": "+ 1 vèsè ({range}) · kontinye nan Biblos",
  "verse.colorTitle": "Personnalize koulè a",
  "color.title": "Koulè",
  "color.apply": "Aplike",
  "passage.opening": "N ap louvri chapit la…",
  "passage.reloading": "N ap mete chapit la ajou…",
  "passage.preparingBooks": "N ap prepare lis la…",
  "passage.noVerses": "Pa gen vèsè",
  "passage.empty": "Chwazi yon liv ak yon chapit pou li.",
  "color.modify": "Modifye",
  "color.wheel": "Wou koulè",
  "color.wheelValue": "{hue} · {hex}",
  "color.slots": "Koulè rapid",
  "color.zoom": "Zoum",
  "color.zoomIn": "Grandi",
  "color.zoomOut": "Rapetise",
  "color.slot": "Koulè rapid {n} · {color}",
  "color.slotEmpty": "Koulè rapid {n} · vid",
  "color.hue.white": "Blan",
  "color.hue.lightGray": "Gri klè",
  "color.hue.gray": "Gri",
  "color.hue.black": "Nwa",
  "color.hue.pink": "Woz",
  "color.hue.red": "Wouj",
  "color.hue.orange": "Zoranj",
  "color.hue.yellow": "Jòn",
  "color.hue.green": "Vèt",
  "color.hue.cyan": "Syan",
  "color.hue.blue": "Ble",
  "color.hue.purple": "Vyolèt",
  "word.placeholder": "Chèche nan Bib la…",
  "word.aria": "Chèche yon mo oswa yon ekspresyon nan Bib la",
  "word.panel": "Rechèch nan Bib la",
  "word.short": "Rechèch",
  "word.ot": "Ansyen",
  "word.nt": "Nouvo",
  "word.dc": "Dewoterokanonik",
  "word.recents": "RESAN",
  "word.suggestions": "SIJESYON",
  "word.quoteTip": "Konsèy : mete yon ekspresyon ant gimè pou jwenn li egzakteman, egz. « lavi ki p ap janm fini an ».",
  "word.filterBook": "Filtre yon liv…",
  "word.apply": "Aplike ({n} pasaj)",
  "word.showAll": "Montre tout ({n})",
  "word.partial": "{shown} sou {total} pasaj",
  "word.range": "{start}–{end} sou {total} pasaj",
  "word.count": "{n} pasaj",
  "word.pagination": "Pajinasyon rezilta yo",
  "word.page": "Paj {n}",
  "word.empty": "Pa gen pasaj jwenn",
  "word.emptyInBook":
    "Pa gen rezilta pou « {query} » nan {book}.",
  "word.outsideBook":
    "Pa gen pasaj nan {book}. Nou montre rezilta deyò liv sa a.",
  "word.emptyBooks": "Pa gen liv jwenn",
  "word.fuzzy":
    "Pa gen rezilta egzak. Nou montre pasaj pou mo ki sanble.",
  "word.or":
    "Pa gen vèsè ak tout mo yo. Pasaj ki gen yon pati nan rechèch ou a:",
  "word.unavailable": "Rechèch pa disponib",
};

const TABLES: Record<UiLocale, Dict> = { fr: FR, ht: HT };

export function uiCopy(locale: UiLocale): Dict {
  return TABLES[locale] ?? FR;
}

export function formatUiCopy(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    String(vars[key] ?? `{${key}}`),
  );
}
