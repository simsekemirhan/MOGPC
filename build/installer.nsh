; Kaldırma/güncelleme sırasında kabuğu (görev çubuğu + masaüstü simgeleri) geri getir.
!macro customUnInstall
  ; MogHelper kendi bekçi süreciyle zaten geri yükler; yine de MOG çalışıyorsa kapat.
  nsExec::Exec 'taskkill /F /IM MOG.exe'
  nsExec::Exec 'taskkill /F /IM MogHelper.exe'
  nsExec::Exec 'cmd /c start explorer.exe'
!macroend

!macro customInit
  nsExec::Exec 'taskkill /F /IM MOG.exe'
!macroend
