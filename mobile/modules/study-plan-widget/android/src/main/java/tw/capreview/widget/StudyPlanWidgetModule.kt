package tw.capreview.widget

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class StudyPlanWidgetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StudyPlanWidget")

    Function("syncSnapshot") { json: String ->
      val context = appContext.reactContext
      if (context == null) {
        false
      } else {
        StudyPlanWidgetStore.save(context, json)
        StudyPlanWidgetProvider.updateAll(context)
        true
      }
    }

    Function("refresh") {
      val context = appContext.reactContext
      if (context == null) {
        false
      } else {
        StudyPlanWidgetProvider.updateAll(context)
        true
      }
    }
  }
}
