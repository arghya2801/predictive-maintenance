# Notebook review and tested improvements

## Result

Final test on 2,000 rows that no experiment used, with 68 failures. I ran it once.

| Setup | Failures caught | False alarms | Cost |
|---|---|---|---|
| No model | 0 | 0 | $700k |
| Shipped logistic regression setup, threshold 0.50 | 3 | 1 | $678k |
| Notebook's gradient boosting, threshold 0.50 | 39 | 7 | $393k |
| New gradient boosting, threshold 0.50 | 60 | 3 | $212k |
| New gradient boosting, threshold 0.35 chosen by cost | 63 | 8 | $197k |
| Three published rules, no ML | 63 | 0 | $181k |

Cost uses the notebook's own hypothetical figures: $2,050 for a maintenance visit, $10,300 for a missed failure. All three models were retrained on the same 8,000 rows.

## What the notebook did

1. Loaded 10,000 rows with 339 failures, and plotted distributions and correlations.
2. Added power and temperature difference. Dropped speed, torque and both raw temperatures.
3. Compared 15 models with PyCaret. Gradient boosting came first by AUC.
4. Compared them again with a custom cost metric, then saved the model listed first, logistic regression.

A rerun with the same PyCaret and scikit-learn versions gave the same scores for 13 of 15 models. Logistic regression's AUC differs by 0.0003, and QDA, one of the weakest models, differs more. Both confusion matrices match exactly.

## Problems found

**The cost metric never ran.** PyCaret calls it with an extra argument, `pos_label`, which the function doesn't accept. PyCaret recorded each error as a score of 0. Every model tied at 0, so logistic regression was saved by accident. With `**kwargs` added to the function:

| Model | Fixed cost-benefit score, higher is better |
|---|---|
| Gradient boosting | 98,410 |
| Random forest | 96,970 |
| LightGBM | 94,935 |
| Decision tree | 88,400 |
| Logistic regression | 7,840 |

**Useful columns were dropped.** Heat failures depend on speed, and overstrain failures depend on tool wear times torque. The model could see neither.

**Accuracy hid the problem.** 96.6% of rows are not failures, so a model that never alerts scores 96.6%.

**The threshold stayed at 0.50.** A missed failure costs about five times as much as a maintenance visit, so the best threshold is lower.

**The rules explain almost everything.** The dataset is synthetic, and three published rules match it exactly:

| Rule | Rows flagged | False alarms |
|---|---|---|
| Heat: temperature difference under 8.6 K and speed under 1,380 rpm | 115 | 0 |
| Power: under 3,500 W or over 9,000 W | 95 | 0 |
| Overstrain: wear times torque over 11,000 for L, 12,000 for M, 13,000 for H | 98 | 0 |

The rules miss 52 failures. 43 are tool wear failures, which look close to random: 790 rows have wear between 200 and 240 minutes, and only 42 of them are tool wear failures. The other 9 are marked as failures with the cause "No Failure".

## Improvements tested

3 repeats of 5-fold cross-validation on the 8,000 development rows. Lower cost is better. AP is average precision, where higher is better. The rules cost $943k on these rows, and no model costs $2,791k.

| Change | AP | Cost | Verdict |
|---|---|---|---|
| Shipped setup | 0.383 | $2,230k | Baseline |
| Switch to gradient boosting | 0.714 | $1,574k | Keep |
| Add wear times torque | 0.775 | $1,423k | Keep |
| Add speed and torque as well as wear times torque | 0.875 | $1,021k | Keep, picked |
| Also add both raw temperatures | 0.881 | $1,017k | Skip, see below |
| Feed in the published overstrain limits | 0.891 | $1,026k | Skip, no cost gain |
| Give failures more weight | 0.872 | $1,089k | Skip, worse |
| Remove rows with unclear labels from training | 0.883 | $1,018k | Skip, no real gain |
| Tune gradient boosting, 5 variants | 0.834 to 0.892 | $1,026k to $1,052k | Skip, none cost less |

Other models with the same features plus raw temperatures:

| Model | AP | Cost |
|---|---|---|
| Gradient boosting | 0.881 | $1,017k |
| Random forest | 0.882 | $1,028k |
| LightGBM | 0.859 | $1,091k |
| CatBoost | 0.862 | $1,129k |
| Hist gradient boosting | 0.856 | $1,150k |
| XGBoost | 0.839 | $1,191k |
| Extra trees | 0.823 | $1,207k |
| Logistic regression, scaled | 0.477 | $1,997k |

Random forest is a tie. The boosting libraries used default settings.

**Why the raw temperatures were left out.** When tested on consecutive blocks of rows, a harder test, the model without them did better: AP 0.840 against 0.763, and $1,104k against $1,140k. 84 of the 89 heat failures in the development rows fall in one block, so raw temperatures probably let the model memorize that period.

## What this means for the site

- Ship gradient boosting with the picked features. Set the threshold by cost.
- Show the rules next to the model and say they win slightly. On this dataset ML relearns the rules from data, and it can't do much better than them.
- State that tool wear failures are mostly missed. The final test caught 1 of 4.
- The final test had only 68 failures, so a few either way is noise. The cross-validated recall, 81%, is a safer figure to quote than 63 of 68.

## Later change: fewer false alarms in unusual conditions

The simulator showed the model predicting failures for worn tools at high speed, where the rules say it is safe. The training data has almost no readings there. I compared fixes using training data only, and chose to require at least 20 readings behind each decision (`min_samples_leaf=20` in `api/train.py`).

| | Before | After |
|---|---|---|
| Safe conditions wrongly flagged, wear over 180 min and speed over 1,800 rpm | 63% | 16% |
| Failures caught, cross-validated on 271 | 222 | 218 |
| Failures caught, held-out test of 68 | 63 | 59 |
| False alarms, held-out test | 8 | 0 |
| Cost, held-out test | $197k | $214k |

The first row comes from simulated conditions checked against the published rules, not from real readings. The tables above describe the model before this change. The held-out test has now been used for two models, so it is no longer a completely fresh test.

## Rerun it

`.venv` uses Python 3.13 and `.venv-notebook` uses 3.11. To rebuild them:

```
.venv\Scripts\python -m pip install scikit-learn==1.10.0 pandas numpy joblib lightgbm xgboost catboost
.venv-notebook\Scripts\python -m pip install pycaret==3.3.2 scikit-learn==1.4.2 numpy==1.26.4 pandas==2.1.4 matplotlib==3.7.5 joblib==1.3.2 scipy==1.11.4 lightgbm==4.5.0 xgboost==2.1.4 "setuptools<76" six
```

Then:

```
.venv\Scripts\python notebook\experiments.py final
.venv-notebook\Scripts\python notebook\reproduce.py compare
.venv-notebook\Scripts\python notebook\reproduce.py cost
```

`experiments.py` also takes `data`, `features`, `limits`, `models`, `imbalance`, `tuning` and `blocked`.
