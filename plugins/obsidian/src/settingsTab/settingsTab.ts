import { PluginSettingTab, Setting } from 'obsidian'
import type { Plugin } from 'obsidian'
import { CORRECTION_INSTRUCTIONS_MAX_LENGTH, PROFILES } from '@stylistic/core'
import type { AnalysisProfileId } from '@stylistic/core'
import {
  ANALYSIS_PROFILE_LABEL,
  CORRECTION_INSTRUCTIONS_COPY,
  SAVE_BUTTON_COPY,
  SETTINGS_SAVED_MESSAGE
} from '@stylistic/design'
import { MISSING_TOKEN_MESSAGE } from '../hubAccess/hubAccess.constants'
import { REPORT_FAILURES_COPY } from './settingsTab.constants'
import { normalizeInstructions, saveFailureMessage } from './settingsTab.helpers'
import type { SettingsHost } from './settingsTab.types'

/** The analysis profile (kept in the plugin's own file) and the correction instructions (kept by the hub). */
export class StylisticSettingTab extends PluginSettingTab {
  constructor(plugin: Plugin, private readonly host: SettingsHost) {
    super(plugin.app, plugin)
  }

  display(): void {
    const { containerEl } = this
    containerEl.empty()

    new Setting(containerEl).setName(ANALYSIS_PROFILE_LABEL).addDropdown((dropdown) => {
      PROFILES.forEach((profile) => dropdown.addOption(profile.id, profile.label))
      dropdown.setValue(this.host.profile()).onChange(async (value) => {
        this.host.setProfile(value as AnalysisProfileId)
        await this.host.store.saveProfile(this.host.profile())
      })
    })

    new Setting(containerEl).setName(REPORT_FAILURES_COPY.label).setDesc(REPORT_FAILURES_COPY.description).addToggle((toggle) => {
      void this.host.store.loadReportFailures().then((enabled) => toggle.setValue(enabled))
      toggle.onChange((enabled) => this.host.store.saveReportFailures(enabled))
    })

    let draft = ''
    const status = containerEl.createDiv({ cls: 'stylistic-settings-status' })
    const hub = this.host.hub()
    const instructions = new Setting(containerEl).setName(CORRECTION_INSTRUCTIONS_COPY.title).setDesc(CORRECTION_INSTRUCTIONS_COPY.description)
    instructions.addTextArea((area) => {
      area.setPlaceholder(CORRECTION_INSTRUCTIONS_COPY.placeholder).onChange((value) => (draft = value))
      area.inputEl.maxLength = CORRECTION_INSTRUCTIONS_MAX_LENGTH
      area.inputEl.rows = 6
      if (!hub) return void (area.inputEl.disabled = true)
      hub.preferences().then(
        (preferences) => {
          draft = preferences.correctionInstructions ?? ''
          area.setValue(draft)
        },
        (error) => status.setText(saveFailureMessage(error))
      )
    })
    instructions.addButton((button) => {
      button.setButtonText(SAVE_BUTTON_COPY.label).setCta()
      button.buttonEl.ariaLabel = SAVE_BUTTON_COPY.ariaLabel
      button.onClick(async () => {
        if (!hub) return status.setText(MISSING_TOKEN_MESSAGE)
        button.setDisabled(true).setButtonText(SAVE_BUTTON_COPY.saving)
        try {
          await hub.savePreferences(normalizeInstructions(draft))
          status.setText(SETTINGS_SAVED_MESSAGE)
        } catch (error) {
          status.setText(saveFailureMessage(error))
        } finally {
          button.setDisabled(false).setButtonText(SAVE_BUTTON_COPY.label)
        }
      })
    })
    if (!hub) status.setText(MISSING_TOKEN_MESSAGE)
  }
}
