#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/// Forwards one call to react-native-callkeep (Objective-C), so the Swift code can report a ring
/// to CallKit through the same CXProvider the rest of the app uses.
@interface KoraCallKeepBridge : NSObject

+ (void)reportIncomingCall:(NSString *)uuid
                    caller:(NSString *)caller
                   payload:(NSDictionary *)payload
                completion:(void (^)(void))completion;

@end

NS_ASSUME_NONNULL_END
