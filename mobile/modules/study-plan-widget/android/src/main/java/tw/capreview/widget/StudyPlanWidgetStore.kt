package tw.capreview.widget

import android.content.Context
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

internal data class WidgetTask(
  val subjectId: String,
  val name: String,
  val shortName: String,
  val color: String,
  val chapters: Int,
  val questions: Int,
)

internal data class WidgetSnapshot(
  val examDateMs: Long,
  val days: Map<String, List<WidgetTask>>,
  val progressDate: String,
  val read: Int,
  val answered: Int,
)

/**
 * Persists the last self-contained snapshot pushed from JS. Keeping the full
 * upcoming schedule on-device lets the widget roll over at midnight, redraw
 * on timezone/date changes and show the exam countdown without booting JS.
 */
internal object StudyPlanWidgetStore {
  private const val PREFS_NAME = "capreview_study_widget"
  private const val KEY_SNAPSHOT = "snapshot_v1"

  fun save(context: Context, json: String) {
    context.applicationContext
      .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_SNAPSHOT, json)
      .apply()
  }

  fun load(context: Context): WidgetSnapshot? {
    val raw = context.applicationContext
      .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getString(KEY_SNAPSHOT, null) ?: return null
    return parse(raw)
  }

  fun dateKey(calendar: Calendar = Calendar.getInstance()): String {
    return String.format(
      Locale.US,
      "%04d-%02d-%02d",
      calendar.get(Calendar.YEAR),
      calendar.get(Calendar.MONTH) + 1,
      calendar.get(Calendar.DAY_OF_MONTH),
    )
  }

  private fun parse(json: String): WidgetSnapshot? {
    return try {
      val root = JSONObject(json)
      val days = mutableMapOf<String, List<WidgetTask>>()
      root.optJSONObject("days")?.let { daysObj ->
        val keys = daysObj.keys()
        while (keys.hasNext()) {
          val key = keys.next()
          val arr = daysObj.optJSONArray(key) ?: continue
          val list = ArrayList<WidgetTask>()
          for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val subjectId = o.optString("subjectId", "")
            if (subjectId.isEmpty()) continue
            list.add(
              WidgetTask(
                subjectId = subjectId,
                name = o.optString("name", subjectId).ifEmpty { subjectId },
                shortName = o.optString("shortName", subjectId).ifEmpty { subjectId },
                color = o.optString("color", "#F2C14E"),
                chapters = o.optInt("chapters", 0).coerceAtLeast(0),
                questions = o.optInt("questions", 0).coerceAtLeast(0),
              ),
            )
          }
          if (list.isNotEmpty()) days[key] = list
        }
      }
      val progress = root.optJSONObject("progress")
      WidgetSnapshot(
        examDateMs = root.optLong("examDateMs", 0L),
        days = days,
        progressDate = progress?.optString("date", "") ?: "",
        read = progress?.optInt("read", 0)?.coerceAtLeast(0) ?: 0,
        answered = progress?.optInt("answered", 0)?.coerceAtLeast(0) ?: 0,
      )
    } catch (_: Exception) {
      null
    }
  }
}
