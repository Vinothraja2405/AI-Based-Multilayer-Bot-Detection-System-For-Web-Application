import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score
import os
import joblib

MODEL_PATH = "bot_xgb_model.json"

def generate_synthetic(n=10000, seed=42):
    """
    Generates a synthetic dataset for bot detection with realistic feature distributions.
    This version aligns with the features to be collected by the updated botSDK.js.
    """
    np.random.seed(seed)
    
    # Feature generation with some overlap to make classification non-trivial
    data = []
    
    # Human-like data (60%)
    for _ in range(int(n * 0.6)):
        row = {
            "webdriver": 0,
            "plugins": np.random.randint(2, 10),
            "mouse_entropy": np.random.uniform(0.5, 1.5),
            "mouse_velocity_var": np.random.uniform(0.2, 1.0),
            "typing_jitter": np.random.uniform(0.2, 1.0),
            "clicks": np.random.poisson(5),
            "scrolls": np.random.poisson(3),
            "touches": np.random.binomial(1, 0.3),
            "idle_mean": np.random.normal(800, 400),
            "api_key_valid": 1,
            "label": 0  # Human
        }
        data.append(row)

    # Malicious Bot-like data (20%)
    for _ in range(int(n * 0.2)):
        row = {
            "webdriver": 1,
            "plugins": np.random.randint(0, 2),
            "mouse_entropy": np.random.uniform(0.0, 0.3),
            "mouse_velocity_var": np.random.uniform(0.0, 0.1),
            "typing_jitter": np.random.uniform(0.0, 0.2),
            "clicks": np.random.randint(5, 20),
            "scrolls": np.random.randint(0, 5),
            "touches": 0,
            "idle_mean": np.random.normal(50, 20),
            "api_key_valid": 0,
            "label": 1  # Malicious Bot
        }
        data.append(row)

    # Trusted Bot-like data (20%)
    for _ in range(int(n * 0.2)):
        row = {
            "webdriver": 1,
            "plugins": np.random.randint(0, 2),
            "mouse_entropy": np.random.uniform(0.0, 0.3),
            "mouse_velocity_var": np.random.uniform(0.0, 0.1),
            "typing_jitter": np.random.uniform(0.0, 0.2),
            "clicks": np.random.randint(5, 20),
            "scrolls": np.random.randint(0, 5),
            "touches": 0,
            "idle_mean": np.random.normal(50, 20),
            "api_key_valid": 0,
            "label": 1  # Malicious Bot
        }
        data.append(row)

    df = pd.DataFrame(data)
    df = df.sample(frac=1).reset_index(drop=True)  # Shuffle the data
    return df

def train():
    print("Generating synthetic data...")
    df = generate_synthetic()
    
    # Save a CSV for reference
    df.to_csv("updated_bot_dataset.csv", index=False)
    print("Updated dataset saved to updated_bot_dataset.csv")

    X = df.drop(columns=["label"])
    y = df["label"]
    
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    
    model = xgb.XGBClassifier(
        objective="multi:softprob",
        num_class=3,
        n_estimators=200,
        max_depth=6,
        learning_rate=0.08,
        eval_metric="mlogloss",
    )
    
    print("Training model...")
    model.fit(X_train, y_train)

    print("Evaluating model...")
    predictions = model.predict(X_test)
    predictions = np.argmax(predictions, axis=1) if len(predictions.shape) > 1 else predictions
    accuracy = accuracy_score(y_test, predictions)
    report = classification_report(
    y_test, predictions,
    target_names=["Human", "Malicious Bot", "Trusted Bot"],
    labels=[0, 1, 2]
)
    
    print(f"\nModel Accuracy: {accuracy:.4f}")
    print("\nClassification Report:\n", report)

    model.save_model(MODEL_PATH)
    print(f"\nModel saved to {MODEL_PATH}")

if __name__ == "__main__":
    train()