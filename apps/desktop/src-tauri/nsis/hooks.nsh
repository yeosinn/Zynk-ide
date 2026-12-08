!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    DeleteRegKey HKCU "Software\Classes\*\shell\ZynkIDE"
    DeleteRegKey HKCU "Software\Classes\Directory\shell\ZynkIDE"
    DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\ZynkIDE"
  ${EndIf}
!macroend
