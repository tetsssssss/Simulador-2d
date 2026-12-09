using UnrealBuildTool;
public class SportAmericansEditorTarget : TargetRules {
  public SportAmericansEditorTarget(TargetInfo Target) : base(Target) { Type = TargetType.Editor; DefaultBuildSettings = BuildSettingsVersion.Latest; IncludeOrderVersion = EngineIncludeOrderVersion.Latest; ExtraModuleNames.Add("SportAmericans"); }
}
