using UnrealBuildTool;
public class SportAmericansEditorTarget : TargetRules {
  public SportAmericansEditorTarget(TargetInfo Target) : base(Target) { Type = TargetType.Editor; DefaultBuildSettings = BuildSettingsVersion.Latest; ExtraModuleNames.Add("SportAmericans"); }
}
