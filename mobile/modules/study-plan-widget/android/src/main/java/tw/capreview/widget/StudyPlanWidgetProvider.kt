package tw.capreview.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/**
 * Home-screen widget: today's study plan + days until the next 會考.
 * Reads the snapshot saved by the JS bridge; never needs the app process.
 */
class StudyPlanWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray,
  ) {
    for (widgetId in appWidgetIds) {
      updateWidget(context, appWidgetManager, widgetId)
    }
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetId: Int,
    newOptions: Bundle,
  ) {
    updateWidget(context, appWidgetManager, appWidgetId)
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    when (intent.action) {
      ACTION_REFRESH,
      Intent.ACTION_DATE_CHANGED,
      Intent.ACTION_TIME_CHANGED,
      Intent.ACTION_TIMEZONE_CHANGED,
      Intent.ACTION_MY_PACKAGE_REPLACED
      -> updateAll(context)
    }
  }

  companion object {
    const val ACTION_REFRESH = "tw.capreview.app.action.REFRESH_STUDY_WIDGET"

    private val ROW_IDS = intArrayOf(
      R.id.widget_task_1,
      R.id.widget_task_2,
      R.id.widget_task_3,
      R.id.widget_task_4,
    )
    private val BAR_IDS = intArrayOf(
      R.id.widget_bar_1,
      R.id.widget_bar_2,
      R.id.widget_bar_3,
      R.id.widget_bar_4,
    )
    private val TITLE_IDS = intArrayOf(
      R.id.widget_title_1,
      R.id.widget_title_2,
      R.id.widget_title_3,
      R.id.widget_title_4,
    )
    private val DETAIL_IDS = intArrayOf(
      R.id.widget_detail_1,
      R.id.widget_detail_2,
      R.id.widget_detail_3,
      R.id.widget_detail_4,
    )

    fun updateAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val ids = manager.getAppWidgetIds(
        ComponentName(context.applicationContext, StudyPlanWidgetProvider::class.java),
      )
      for (widgetId in ids) {
        updateWidget(context, manager, widgetId)
      }
    }

    private fun updateWidget(
      context: Context,
      manager: AppWidgetManager,
      widgetId: Int,
    ) {
      val views = RemoteViews(context.packageName, R.layout.study_widget)
      // The XML preview shows sample rows; every update starts from all rows
      // hidden so removing a task never leaves stale preview text behind.
      hideAllRows(views)
      val now = Calendar.getInstance()
      val todayKey = StudyPlanWidgetStore.dateKey(now)
      val dateLabel = SimpleDateFormat("M/d E", Locale.TRADITIONAL_CHINESE).format(now.time)
      views.setTextViewText(R.id.widget_date, dateLabel)
      pendingPlanIntent(context)?.let { pending ->
        views.setOnClickPendingIntent(R.id.study_widget_root, pending)
      }

      val snapshot = StudyPlanWidgetStore.load(context)
      if (snapshot == null) {
        hideAllRows(views)
        views.setTextViewText(R.id.widget_dday, "距會考 —")
        views.setTextViewText(R.id.widget_summary, "尚未同步學習計畫")
        views.setViewVisibility(R.id.widget_empty, View.VISIBLE)
        views.setTextViewText(
          R.id.widget_empty,
          "開啟 CAPReview 後\n這裡會顯示今天的計畫與會考倒數",
        )
        views.setTextViewText(R.id.widget_footer, "點一下開啟 CAPReview →")
        manager.updateAppWidget(widgetId, views)
        return
      }

      views.setTextViewText(R.id.widget_dday, ddayLabel(snapshot.examDateMs, now))
      val tasks = snapshot.days[todayKey].orEmpty()
      if (tasks.isEmpty()) {
        hideAllRows(views)
        views.setTextViewText(R.id.widget_summary, "尚未安排，點一下開始規劃")
        views.setViewVisibility(R.id.widget_empty, View.VISIBLE)
        views.setTextViewText(
          R.id.widget_empty,
          "今天還沒有讀書計畫\n點一下，30 秒排好今天的進度",
        )
        views.setTextViewText(R.id.widget_footer, "點一下安排今天的讀書計畫 →")
        manager.updateAppWidget(widgetId, views)
        return
      }

      views.setViewVisibility(R.id.widget_empty, View.GONE)
      val chapters = tasks.sumOf { it.chapters }
      val questions = tasks.sumOf { it.questions }
      val summaryParts = mutableListOf("${tasks.size} 科")
      if (chapters > 0) summaryParts.add("讀 $chapters 章")
      if (questions > 0) summaryParts.add("寫 $questions 題")
      views.setTextViewText(R.id.widget_summary, summaryParts.joinToString("・"))

      val maxRows = maxRowsFor(manager.getAppWidgetOptions(widgetId))
      val showMoreRow = tasks.size > maxRows && maxRows >= 3
      val shown = if (showMoreRow) maxRows - 1 else minOf(tasks.size, maxRows)
      for (i in 0 until shown) {
        val task = tasks[i]
        views.setViewVisibility(ROW_IDS[i], View.VISIBLE)
        views.setTextViewText(TITLE_IDS[i], task.name)
        views.setTextViewText(DETAIL_IDS[i], taskDetail(task))
        views.setInt(BAR_IDS[i], "setBackgroundColor", parseColor(task.color))
      }
      if (showMoreRow) {
        val i = shown
        views.setViewVisibility(ROW_IDS[i], View.VISIBLE)
        views.setTextViewText(TITLE_IDS[i], "還有 ${tasks.size - shown} 個科目")
        views.setTextViewText(DETAIL_IDS[i], "點一下查看")
        views.setInt(BAR_IDS[i], "setBackgroundColor", parseColor("#F2C14E"))
      }

      val progressText = if (snapshot.progressDate == todayKey) {
        val parts = mutableListOf<String>()
        if (chapters > 0) parts.add("已讀 ${minOf(snapshot.read, chapters)}/$chapters 章")
        if (questions > 0) parts.add("已寫 ${minOf(snapshot.answered, questions)}/$questions 題")
        parts.joinToString("・")
      } else {
        ""
      }
      val extraInFooter = if (showMoreRow) 0 else tasks.size - shown
      val footer = when {
        progressText.isNotEmpty() && extraInFooter > 0 -> "$progressText・+$extraInFooter 科 →"
        progressText.isNotEmpty() -> "$progressText →"
        extraInFooter > 0 -> "還有 $extraInFooter 科・點一下查看 →"
        else -> "點一下查看完整計畫 →"
      }
      views.setTextViewText(R.id.widget_footer, footer)
      manager.updateAppWidget(widgetId, views)
    }

    private fun hideAllRows(views: RemoteViews) {
      for (id in ROW_IDS) views.setViewVisibility(id, View.GONE)
    }

    private fun maxRowsFor(options: Bundle): Int {
      val minHeight = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0)
      return when {
        minHeight <= 0 -> 2
        minHeight >= 250 -> 4
        minHeight >= 170 -> 3
        else -> 2
      }
    }

    private fun taskDetail(task: WidgetTask): String {
      val parts = mutableListOf<String>()
      if (task.chapters > 0) parts.add("讀 ${task.chapters} 章")
      if (task.questions > 0) parts.add("寫 ${task.questions} 題")
      return parts.joinToString("・")
    }

    private fun ddayLabel(examDateMs: Long, now: Calendar): String {
      if (examDateMs <= 0L) return "距會考 —"
      val today = Calendar.getInstance().apply {
        timeInMillis = now.timeInMillis
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }
      val exam = Calendar.getInstance().apply {
        timeInMillis = examDateMs
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }
      val days = Math.round((exam.timeInMillis - today.timeInMillis).toDouble() / 86_400_000.0).toInt()
      return when {
        days > 0 -> "距會考 $days 天"
        days == 0 -> "今天會考"
        else -> "會考已結束"
      }
    }

    private fun parseColor(value: String): Int {
      return try {
        Color.parseColor(value)
      } catch (_: IllegalArgumentException) {
        Color.parseColor("#F2C14E")
      }
    }

    private fun pendingPlanIntent(context: Context): PendingIntent? {
      return try {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("capreview:///plan")).apply {
          setPackage(context.packageName)
          addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK or
              Intent.FLAG_ACTIVITY_CLEAR_TOP or
              Intent.FLAG_ACTIVITY_SINGLE_TOP,
          )
        }
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        PendingIntent.getActivity(context, 0, intent, flags)
      } catch (_: Exception) {
        null
      }
    }
  }
}
