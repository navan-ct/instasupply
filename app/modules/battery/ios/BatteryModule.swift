import ExpoModulesCore
import UIKit

private let onChange = "onChange"

/// Reads the battery level and Low Power Mode (PLAN.md Section 5.5), using only UIKit and
/// Foundation: `UIDevice` battery monitoring for the level, `ProcessInfo` for Low Power Mode.
public final class BatteryModule: Module {
  private var observers: [NSObjectProtocol] = []

  public func definition() -> ModuleDefinition {
    Name("Battery")

    Events(onChange)

    OnCreate {
      DispatchQueue.main.async {
        UIDevice.current.isBatteryMonitoringEnabled = true
      }
    }

    AsyncFunction("getStateAsync") { () -> [String: Any?] in
      return Self.currentState()
    }.runOnQueue(.main)

    OnStartObserving(onChange) {
      self.startObserving()
    }

    OnStopObserving(onChange) {
      self.stopObserving()
    }

    OnDestroy {
      self.stopObserving()
    }
  }

  /// `level` is between 0 and 1, or nil when the device cannot report it (for example, the
  /// Simulator, which reports -1).
  private static func currentState() -> [String: Any?] {
    let device = UIDevice.current
    device.isBatteryMonitoringEnabled = true
    let level = device.batteryLevel
    let known = level >= 0 && device.batteryState != .unknown
    return [
      "level": known ? Double(level) : nil,
      "lowPowerMode": ProcessInfo.processInfo.isLowPowerModeEnabled
    ]
  }

  private func startObserving() {
    stopObserving()
    let center = NotificationCenter.default
    let names: [Notification.Name] = [
      UIDevice.batteryLevelDidChangeNotification,
      UIDevice.batteryStateDidChangeNotification,
      .NSProcessInfoPowerStateDidChange
    ]
    observers = names.map { name in
      center.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
        self?.sendEvent(onChange, Self.currentState() as [String: Any])
      }
    }
  }

  private func stopObserving() {
    observers.forEach { NotificationCenter.default.removeObserver($0) }
    observers = []
  }
}
