using UnrealBuildTool;
public class SportAmericans : ModuleRules {
  public SportAmericans(ReadOnlyTargetRules Target) : base(Target) {
    PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
    PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine", "InputCore", "Json", "JsonUtilities", "WebSockets" });
  }
}
