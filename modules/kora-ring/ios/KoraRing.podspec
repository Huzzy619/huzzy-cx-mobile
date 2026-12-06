Pod::Spec.new do |s|
  s.name           = 'KoraRing'
  s.version        = '1.0.0'
  s.summary        = 'Kora ringing: PushKit VoIP pushes reported to CallKit (M08)'
  s.license        = 'UNLICENSED'
  s.author         = 'Kora'
  s.homepage       = 'https://kora.cx'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # CallKit is owned by react-native-callkeep; we report rings through it.
  s.dependency 'RNCallKeep'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
